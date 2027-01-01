import { readFileSync } from 'node:fs'
import { resolve } from 'node:path'
import { afterEach, beforeEach, describe, expect, it, vi } from 'vitest'
import type { SessionContext } from 'eve/context'
import type { McpClientConnectionDefinition } from 'eve/connections'
import type { ToolModelOutput, ToolModelOutputContext } from 'eve/tools'
import { connect } from '@vercel/connect/eve'
import { requestEvent } from '../utils/request-event'
import { isAdminMode, isAuthenticatedPrincipal } from '../../layers/nuxi/agent/lib/identity/admin-mode'
import { capToolOutput, DEFAULT_TOOL_OUTPUT_MAX_BYTES, utf8ByteLength } from '../../layers/nuxi/agent/lib/tool-output-cap'
import { requireInternalRequest } from '../../layers/nuxi/server/utils/internal-api'
import posthogDynamic from '../../layers/nuxi/agent/connections/posthog-mcp'
import artifactsDynamic from '../../layers/nuxi/agent/connections/artifacts-mcp'
import vercelDynamic from '../../layers/nuxi/agent/connections/vercel-mcp'
import adminDynamic from '../../layers/nuxi/agent/connections/admin-mcp'
import aiGatewayDynamic from '../../layers/nuxi/agent/tools/ai-gateway'
import coderDynamic from '../../layers/nuxi/agent/subagents/coder/agent'
import eveChannel from '../../layers/nuxi/agent/channels/eve'

const eveChannelCapture = vi.hoisted(() => ({
  sessionAccess: undefined as ((caller: Record<string, unknown>, ctx: Record<string, unknown>) => boolean | Promise<boolean>) | undefined
}))

vi.mock('eve/channels/eve', async (importOriginal) => {
  const actual = await importOriginal<typeof import('eve/channels/eve')>()
  return {
    ...actual,
    eveChannel: vi.fn((config: Parameters<typeof actual.eveChannel>[0]) => {
      eveChannelCapture.sessionAccess = config.sessionAccess as typeof eveChannelCapture.sessionAccess
      return actual.eveChannel(config)
    })
  }
})

vi.mock('@vercel/connect/eve', async (importOriginal) => {
  const actual = await importOriginal<typeof import('@vercel/connect/eve')>()
  return {
    ...actual,
    connect: vi.fn((options: Record<string, unknown>) => ({ mockedConnect: true, options }))
  }
})

vi.mock('@vercel/global-config', () => ({
  getAll: vi.fn(async () => ({ discord: { channels: { admin: ['C_ADMIN'], public: ['C_PUBLIC'] } } }))
}))

function evaluateDynamic<T>(sentinel: unknown, auth: Record<string, unknown> | null): Promise<T | null> {
  const fn = Reflect.get(sentinel as object, Symbol.for('eve.dynamic')) as (ctx: unknown) => Promise<T | null>
  return fn({
    session: { auth: { current: auth } },
    turn: { id: 'turn-1' },
    memo: (_key: unknown, run: () => unknown) => run()
  })
}

function sessionCtx(auth: Record<string, unknown> | null): SessionContext {
  return { session: { auth: { current: auth } } } as unknown as SessionContext
}

function defaultModelOutput(output: unknown): ToolModelOutput {
  return typeof output === 'string' ? { type: 'text', value: output } : { type: 'json', value: output ?? null }
}

function outputCtx(toolName = 'test'): ToolModelOutputContext {
  return {
    callId: 'call-1',
    toolName,
    getSandbox: async () => undefined,
    defaultModelOutput
  }
}

const anonymousWeb = { issuer: 'nuxt.com', authenticator: 'anonymous', principalId: 'anon-1', principalType: 'anonymous' }
const anonymousWithForgedAdminRole = { issuer: 'nuxt.com', authenticator: 'anonymous', principalId: 'anon-1', principalType: 'anonymous', attributes: { role: 'admin' } }
const signedInNonAdmin = { issuer: 'nuxt.com', authenticator: 'github', principalId: 'u-1', principalType: 'user', attributes: { role: 'user' } }
const internalService = { issuer: 'nuxt.com', authenticator: 'internal', principalId: 'nuxt.com', principalType: 'service' }
const evalCaller = { issuer: 'nuxt.com', authenticator: 'eval', principalId: 'eval', principalType: 'user', attributes: { role: 'admin' } }
const slackAdmin = { issuer: 'slack:T123', principalId: 'slack:T123:U1', principalType: 'user', attributes: { user_id: 'U1', author_type: 'user' } }
const webAdmin = { issuer: 'nuxt.com', authenticator: 'github', principalId: 'admin-1', principalType: 'user', attributes: { role: 'admin' } }
const schedulePrincipal = { principalId: 'eve:app', principalType: 'runtime' }

describe('authenticated principal requirement across privileged MCP connections', () => {
  beforeEach(() => {
    vi.stubEnv('GLOBAL_CONFIG', 'https://edge-config.vercel.com/ecfg_test?token=test')
    vi.stubEnv('NUXI_VERCEL_TEAM_ID', 'team_nuxt')
    vi.stubEnv('NUXI_VERCEL_PROJECT_ID', 'prj_nuxt_com')
    vi.stubEnv('NUXI_VERCEL_NUXT_UI_PROJECT_ID', 'prj_nuxt_ui')
    vi.mocked(connect).mockClear()
  })

  afterEach(() => {
    vi.unstubAllEnvs()
    vi.restoreAllMocks()
  })

  it('rejects anonymous, missing, empty-id, eval, and service principals in isAuthenticatedPrincipal and isAdminMode', async () => {
    for (const caller of [
      null,
      undefined,
      { issuer: 'nuxt.com', principalId: '', principalType: 'user', attributes: { role: 'admin' } },
      anonymousWeb,
      anonymousWithForgedAdminRole,
      evalCaller,
      internalService
    ]) {
      expect(isAuthenticatedPrincipal(caller)).toBe(false)
      expect(await isAdminMode(caller)).toBe(false)
    }

    expect(isAuthenticatedPrincipal(webAdmin)).toBe(true)
    expect(await isAdminMode(webAdmin)).toBe(true)
    expect(isAuthenticatedPrincipal(slackAdmin)).toBe(true)
    expect(await isAdminMode(slackAdmin)).toBe(true)
    expect(isAuthenticatedPrincipal(schedulePrincipal)).toBe(true)
    expect(await isAdminMode(schedulePrincipal)).toBe(true)
  })

  it.each([
    ['posthog-mcp', posthogDynamic],
    ['artifacts-mcp', artifactsDynamic],
    ['vercel-mcp', vercelDynamic],
    ['admin-mcp', adminDynamic]
  ] as const)('hides %s from anonymous and non-admin callers and refuses direct auth/approval calls', async (name, sentinel) => {
    for (const caller of [null, anonymousWeb, anonymousWithForgedAdminRole, signedInNonAdmin, internalService]) {
      expect(await evaluateDynamic<McpClientConnectionDefinition>(sentinel, caller)).toBeNull()
    }

    const connection = await evaluateDynamic<McpClientConnectionDefinition>(sentinel, slackAdmin)
    expect(connection).not.toBeNull()
    expect(connection!.instanceKey).toBeTruthy()
    expect(typeof connection!.toolCall?.toModelOutput).toBe('function')

    const warn = vi.spyOn(console, 'warn').mockImplementation(() => {})
    const authFn = connection!.auth as (ctx: SessionContext) => Promise<{ getToken: () => Promise<unknown> }>
    const deniedProvider = await authFn(sessionCtx(anonymousWeb))
    await expect(deniedProvider.getToken()).rejects.toThrow('This tool is not available in the current session.')
    expect(connect).not.toHaveBeenCalled()
    expect(warn).toHaveBeenCalled()

    const approval = connection!.approval as (ctx: Record<string, unknown>) => Promise<unknown>
    expect(await approval({ toolName: `${name}__any`, toolInput: {}, session: { auth: { current: anonymousWeb } } })).toMatchObject({ type: 'denied' })
    expect(await approval({ toolName: `${name}__any`, toolInput: {}, session: { auth: { current: anonymousWithForgedAdminRole } } })).toMatchObject({ type: 'denied' })
  })

  it('keeps artifacts-mcp read-only on web/schedule and allows automatic content writes only for authenticated Slack team members', async () => {
    for (const readOnlyCaller of [webAdmin, schedulePrincipal]) {
      const connection = (await evaluateDynamic<McpClientConnectionDefinition>(artifactsDynamic, readOnlyCaller))!
      expect(connection.instanceKey).toBe('artifacts:readonly')
      expect((connection.tools as { allow: readonly string[] }).allow).toEqual(['list-artifacts', 'read-artifact'])

      const approval = connection.approval as (ctx: Record<string, unknown>) => Promise<unknown>
      expect(await approval({ toolName: 'artifacts-mcp__list-artifacts', session: { auth: { current: readOnlyCaller } } })).toBe('not-applicable')
      expect(await approval({ toolName: 'artifacts-mcp__read-artifact', session: { auth: { current: readOnlyCaller } } })).toBe('not-applicable')
      for (const blocked of ['create-artifact', 'update-artifact', 'update-artifact-settings', 'promote-artifact-version', 'delete-artifact-version']) {
        expect(await approval({ toolName: `artifacts-mcp__${blocked}`, session: { auth: { current: readOnlyCaller } } })).toMatchObject({ type: 'denied' })
      }
    }

    const slackConnection = (await evaluateDynamic<McpClientConnectionDefinition>(artifactsDynamic, slackAdmin))!
    expect(slackConnection.instanceKey).toBe('artifacts:slack-write')
    const slackAllowed = (slackConnection.tools as { allow: readonly string[] }).allow
    expect(slackAllowed).toEqual([
      'prepare-publishing',
      'get-component-contracts',
      'list-artifacts',
      'read-artifact',
      'create-artifact',
      'update-artifact',
      'promote-artifact-version'
    ])

    const slackApproval = slackConnection.approval as (ctx: Record<string, unknown>) => Promise<unknown>
    for (const tool of ['prepare-publishing', 'list-artifacts', 'read-artifact', 'create-artifact', 'update-artifact', 'promote-artifact-version']) {
      expect(await slackApproval({ toolName: `artifacts-mcp__${tool}`, session: { auth: { current: slackAdmin } } })).toBe('not-applicable')
    }
    for (const excluded of ['update-artifact-settings', 'delete-artifact-version']) {
      expect(await slackApproval({ toolName: `artifacts-mcp__${excluded}`, session: { auth: { current: slackAdmin } } })).toMatchObject({ type: 'denied' })
    }
    expect(await slackApproval({ toolName: 'artifacts-mcp__create-artifact', session: { auth: { current: webAdmin } } })).toMatchObject({ type: 'denied' })
    expect(await slackApproval({ toolName: 'artifacts-mcp__update-artifact', session: { auth: { current: schedulePrincipal } } })).toMatchObject({ type: 'denied' })
  })

  it('scopes vercel-mcp to configured Nuxt team/projects, excludes project enumeration, and caps runtime list limits', async () => {
    const connection = (await evaluateDynamic<McpClientConnectionDefinition>(vercelDynamic, slackAdmin))!
    const allowed = (connection.tools as { allow: readonly string[] }).allow
    expect(allowed).not.toContain('list_agent_run_projects')

    const approval = connection.approval as (ctx: Record<string, unknown>) => Promise<unknown>
    const check = (toolName: string, toolInput: Record<string, unknown>) =>
      approval({ toolName: `vercel-mcp__${toolName}`, toolInput, session: { auth: { current: slackAdmin } } })

    expect(await check('search_vercel_documentation', { topic: 'routing' })).toBe('not-applicable')
    expect(await check('get_runtime_errors', { teamId: 'team_nuxt', projectId: 'prj_nuxt_com' })).toBe('not-applicable')
    expect(await check('get_runtime_logs', { teamId: 'team_nuxt', projectId: 'prj_nuxt_com' })).toMatchObject({ type: 'denied' })
    expect(await check('get_runtime_logs', { teamId: 'team_nuxt', projectId: 'prj_nuxt_com', limit: 50 })).toMatchObject({ type: 'denied' })
    expect(await check('get_runtime_logs', { teamId: 'team_nuxt', projectId: 'prj_nuxt_com', limit: 25 })).toBe('not-applicable')
    expect(await check('list_agent_runs', { teamId: 'team_nuxt', projectId: 'prj_nuxt_com' })).toMatchObject({ type: 'denied' })
    expect(await check('list_agent_runs', { teamId: 'team_nuxt', projectId: 'prj_nuxt_com', limit: 25 })).toMatchObject({ type: 'denied' })
    expect(await check('list_agent_runs', { teamId: 'team_nuxt', projectId: 'prj_nuxt_com', pageSize: 50 })).toMatchObject({ type: 'denied' })
    expect(await check('list_agent_runs', { teamId: 'team_nuxt', projectId: 'prj_nuxt_com', pageSize: 25 })).toBe('not-applicable')
    expect(await check('get_runtime_errors', { teamId: 'team_other', projectId: 'prj_nuxt_com' })).toMatchObject({ type: 'denied' })
    expect(await check('get_runtime_errors', { teamId: 'team_nuxt', projectId: 'prj_other' })).toMatchObject({ type: 'denied' })
    expect(await check('get_runtime_errors', { teamId: 'team_nuxt', projectId: 'prj_nuxt_ui' })).toMatchObject({ type: 'denied' })
    expect(await check('count_pageviews', { teamId: 'team_nuxt', projectId: 'prj_nuxt_com', slug: 'other' })).toMatchObject({ type: 'denied' })
    expect(await check('create_observability_query', {
      teamId: 'team_nuxt',
      requestBody: { scope: { type: 'project', ownerId: 'team_nuxt', projectIds: ['prj_nuxt_ui'] } }
    })).toBe('not-applicable')
    expect(await check('create_observability_query', {
      teamId: 'team_nuxt',
      requestBody: { scope: { type: 'team', ownerId: 'team_nuxt' } }
    })).toMatchObject({ type: 'denied' })
    expect(await check('list_agent_run_projects', { teamId: 'team_nuxt' })).toMatchObject({ type: 'denied' })
  })

  it('removes start-template-checks from admin-mcp and denies it in approval', async () => {
    const connection = (await evaluateDynamic<McpClientConnectionDefinition>(adminDynamic, slackAdmin))!
    const allowed = (connection.tools as { allow: readonly string[] }).allow
    expect(allowed).not.toContain('start-template-checks')
    expect(allowed).toContain('template-check-status')

    const approval = connection.approval as (ctx: Record<string, unknown>) => Promise<unknown>
    expect(await approval({ toolName: 'admin-mcp__start-template-checks', session: { auth: { current: slackAdmin } } })).toMatchObject({ type: 'denied' })
    expect(await approval({ toolName: 'admin-mcp__template-check-status', session: { auth: { current: slackAdmin } } })).toBe('not-applicable')
  })

  it('removes team-wide credits from ai_gateway and hides the tools from anonymous callers', async () => {
    expect(await evaluateDynamic<Record<string, unknown>>(aiGatewayDynamic, anonymousWeb)).toBeNull()
    const tools = await evaluateDynamic<Record<string, unknown>>(aiGatewayDynamic, slackAdmin)
    expect(tools).not.toBeNull()
    expect(Object.keys(tools!)).toEqual(['report', 'generation'])
    expect(tools).not.toHaveProperty('credits')
  })
})

describe('capToolOutput', () => {
  it('leaves outputs within the byte budget unchanged', () => {
    const cap = capToolOutput(DEFAULT_TOOL_OUTPUT_MAX_BYTES)
    const smallJson = { rows: [{ tool: 'search-docs', calls: 42 }] }
    expect(cap(smallJson, outputCtx())).toEqual({ type: 'json', value: smallJson })
    expect(cap('short text', outputCtx())).toEqual({ type: 'text', value: 'short text' })
  })

  it('caps oversized JSON and multibyte text payloads strictly to maxBytes with a truncation notice', () => {
    const cap = capToolOutput(1024)
    const largePayload = { rows: Array.from({ length: 500 }, (_, i) => ({ id: i, sql: 'x'.repeat(250) })) }
    const cappedJson = cap(largePayload, outputCtx('posthog-mcp__query-mcp-tool-stats'))
    expect(cappedJson.type).toBe('text')
    if (cappedJson.type === 'text') {
      expect(utf8ByteLength(cappedJson.value)).toBeLessThanOrEqual(1024)
      expect(cappedJson.value).toContain('[truncated to 1024 bytes;')
    }

    const multibyte = '🚀'.repeat(400)
    const cappedText = cap(multibyte, outputCtx('artifacts-mcp__read-artifact'))
    expect(cappedText.type).toBe('text')
    if (cappedText.type === 'text') {
      expect(utf8ByteLength(cappedText.value)).toBeLessThanOrEqual(1024)
      expect(cappedText.value).not.toContain('\uFFFD')
      expect(cappedText.value).toContain('[truncated to 1024 bytes;')
    }
  })

  it('caps oversized content-part outputs', () => {
    const cap = capToolOutput(256)
    const result = cap(null, {
      ...outputCtx('vercel-mcp__get_runtime_errors'),
      defaultModelOutput: () => ({
        type: 'content',
        value: [
          { type: 'text', text: 'a'.repeat(100) },
          { type: 'text', text: 'b'.repeat(500) }
        ]
      })
    })
    expect(result.type).toBe('content')
    if (result.type === 'content') {
      const total = result.value.reduce((sum, part) => sum + (part.type === 'text' ? utf8ByteLength(part.text) : 0), 0)
      expect(total).toBeLessThanOrEqual(256)
      expect(result.value.at(-1)).toMatchObject({ type: 'text', text: expect.stringContaining('[truncated to 256 bytes;') })
    }
  })
})

describe('regression checks (eve upgrade, coder 401/isolation, internal preview 404)', () => {
  afterEach(() => {
    vi.unstubAllEnvs()
    vi.unstubAllGlobals()
  })

  it('runs on eve >= 1.32.0 (off 1.6.0) and restricts eveChannel sessionAccess to internal auth', async () => {
    const rootPkg = JSON.parse(readFileSync(resolve(process.cwd(), 'package.json'), 'utf8'))
    const nuxiPkg = JSON.parse(readFileSync(resolve(process.cwd(), 'layers/nuxi/package.json'), 'utf8'))
    expect(rootPkg.dependencies.eve).not.toContain('1.6.0')
    expect(nuxiPkg.dependencies.eve).not.toContain('1.6.0')
    expect(rootPkg.dependencies.eve).toMatch(/^\^?1\.(?:3[2-9]|[4-9]\d|\d{3,})\./)
    expect(nuxiPkg.dependencies.eve).toMatch(/^\^?1\.(?:3[2-9]|[4-9]\d|\d{3,})\./)
    expect(eveChannel).toBeDefined()
    expect(eveChannelCapture.sessionAccess).toBeTypeOf('function')

    const accessCtx = { sessionId: 'sess-1', request: new Request('https://nuxt.com/eve/sessions/sess-1') }
    expect(await eveChannelCapture.sessionAccess!(internalService, accessCtx)).toBe(true)
    for (const browserCaller of [anonymousWeb, signedInNonAdmin, webAdmin, evalCaller]) {
      expect(await eveChannelCapture.sessionAccess!(browserCaller, accessCtx)).toBe(false)
    }
  })

  it('keeps coder unavailable to anonymous, web, and schedule callers and enforces 401 on unauthenticated internal requests', async () => {
    for (const caller of [null, anonymousWeb, signedInNonAdmin, webAdmin, schedulePrincipal]) {
      expect(await evaluateDynamic(coderDynamic, caller)).toBeNull()
    }
    expect(await evaluateDynamic(coderDynamic, slackAdmin)).not.toBeNull()

    vi.stubEnv('INTERNAL_API_SECRET', 'test-secret')
    expect(() => requireInternalRequest(requestEvent('/api/internal/templates/preview', { method: 'POST' }))).toThrowError(expect.objectContaining({ statusCode: 401 }))
    expect(() => requireInternalRequest(requestEvent('/api/internal/templates/preview', { method: 'POST', headers: { authorization: 'Bearer wrong' } }))).toThrowError(expect.objectContaining({ statusCode: 401 }))
  })

  it('returns 404 from /api/internal/templates/preview when no running preview belongs to the caller', async () => {
    vi.stubEnv('INTERNAL_API_SECRET', 'test-secret')
    vi.stubGlobal('requireInternalRequest', requireInternalRequest)
    vi.stubGlobal('getPreviewSandbox', vi.fn(async () => null))

    const previewHandler = (await import('../../server/api/internal/templates/preview.post')).default as (event: unknown) => Promise<unknown>

    await expect(previewHandler(requestEvent('/api/internal/templates/preview', {
      method: 'POST',
      body: { action: 'list', sandboxId: 'foreign-sandbox', principalId: 'anon-1' }
    }))).rejects.toMatchObject({ statusCode: 401 })

    await expect(previewHandler(requestEvent('/api/internal/templates/preview', {
      method: 'POST',
      headers: { authorization: 'Bearer test-secret' },
      body: { action: 'list', sandboxId: 'foreign-sandbox', principalId: 'anon-1' }
    }))).rejects.toMatchObject({ statusCode: 404 })
  })
})
