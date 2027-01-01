import { afterEach, beforeEach, describe, expect, it, vi } from 'vitest'
import type { SessionContext } from 'eve/context'
import type { McpClientConnectionDefinition } from 'eve/connections'
import { connect } from '@vercel/connect/eve'
import posthogDynamic, { POSTHOG_MCP_INSTRUCTIONS } from '../../layers/nuxi/agent/connections/posthog-mcp'
import adminInstructions from '../../layers/nuxi/agent/instructions/admin'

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

const evaluatePosthog = Reflect.get(posthogDynamic, Symbol.for('eve.dynamic')) as (ctx: unknown) => Promise<McpClientConnectionDefinition | null>

function dynamicCtx(auth: Record<string, unknown> | null) {
  return {
    session: { auth: { current: auth } },
    turn: { id: 'turn-1' },
    memo: (_key: unknown, fn: () => unknown) => fn()
  }
}

function sessionCtx(auth: Record<string, unknown> | null): SessionContext {
  return { session: { auth: { current: auth } } } as unknown as SessionContext
}

const slackAdmin = {
  issuer: 'slack:T123',
  principalId: 'slack:T123:U1',
  principalType: 'user',
  attributes: { user_id: 'U1', author_type: 'user' }
}

const schedulePrincipal = { principalId: 'eve:app', principalType: 'runtime' }

describe('posthog-mcp connection', () => {
  beforeEach(() => {
    vi.stubEnv('GLOBAL_CONFIG', 'https://edge-config.vercel.com/ecfg_test?token=test')
    vi.mocked(connect).mockClear()
  })

  afterEach(() => {
    vi.unstubAllEnvs()
    vi.restoreAllMocks()
  })

  it('is omitted completely for anonymous and non-admin callers', async () => {
    expect(await evaluatePosthog(dynamicCtx(null))).toBeNull()
    expect(await evaluatePosthog(dynamicCtx({ issuer: 'nuxt.com', principalId: 'anon', principalType: 'anonymous' }))).toBeNull()
    expect(await evaluatePosthog(dynamicCtx({ issuer: 'nuxt.com', principalId: 'u1', principalType: 'user', attributes: { role: 'user' } }))).toBeNull()
    expect(await evaluatePosthog(dynamicCtx({ issuer: 'discord', principalId: 'discord:U1', principalType: 'user', attributes: { channel_id: 'C_PUBLIC' } }))).toBeNull()
  })

  it('requests only the allow-listed read-only tools without raw SQL or schema enumeration', async () => {
    const posthogConnection = await evaluatePosthog(dynamicCtx(slackAdmin))
    expect(posthogConnection).not.toBeNull()
    const url = new URL(posthogConnection!.url)
    expect(`${url.origin}${url.pathname}`).toBe('https://mcp.posthog.com/mcp')
    const queryTools = url.searchParams.get('tools')?.split(',') ?? []
    expect(queryTools).toEqual((posthogConnection!.tools as { allow: readonly string[] }).allow)
    expect(queryTools).toContain('query-mcp-tool-stats')
    expect(queryTools).toContain('query-mcp-missing-capabilities')
    expect(queryTools).not.toContain('execute-sql')
    expect(queryTools).not.toContain('read-data-schema')
    expect(queryTools).not.toContain('query-mcp-tool-top-users')
    expect(queryTools).not.toContain('organizations-get')
    expect(queryTools).not.toContain('projects-get')
    expect(queryTools).not.toContain('switch-project')
    expect(queryTools).not.toContain('mcp-analytics-sessions-generate-intent')
  })

  it('is read-only, pinned to the nuxt.com project, and uses distinct instance keys per auth mode', async () => {
    const interactive = await evaluatePosthog(dynamicCtx(slackAdmin))
    const scheduled = await evaluatePosthog(dynamicCtx(schedulePrincipal))
    expect(interactive?.headers).toEqual({
      'x-posthog-mcp-mode': 'tools',
      'x-posthog-read-only': 'true',
      'x-posthog-organization-id': '01a25fa0-3b6e-0000-34ed-6095add87b54',
      'x-posthog-project-id': '392831'
    })
    expect(interactive?.instanceKey).toBe('posthog:user:readonly')
    expect(scheduled?.instanceKey).toBe('posthog:schedule:readonly')
  })

  it('blocks non-admin callers in auth and approval before reaching PostHog', async () => {
    const warn = vi.spyOn(console, 'warn').mockImplementation(() => {})
    const posthogConnection = (await evaluatePosthog(dynamicCtx(slackAdmin)))!
    const authFn = posthogConnection.auth as (ctx: SessionContext) => Promise<{ principalType: string, getToken: () => Promise<unknown> }>
    const anonAuth = { issuer: 'nuxt.com', principalId: 'anon', principalType: 'anonymous' }
    const provider = await authFn(sessionCtx(anonAuth))

    await expect(provider.getToken()).rejects.toThrow('This tool is not available in the current session.')
    expect(connect).not.toHaveBeenCalled()
    expect(warn).toHaveBeenCalledWith('[nuxi:posthog-mcp] blocked non-admin access')

    const approval = posthogConnection.approval as (ctx: Record<string, unknown>) => Promise<unknown>
    expect(await approval({ toolName: 'posthog-mcp__query-mcp-tool-stats', session: { auth: { current: anonAuth } } })).toMatchObject({ type: 'denied' })
    expect(await approval({ toolName: 'posthog-mcp__execute-sql', session: { auth: { current: slackAdmin } } })).toMatchObject({ type: 'denied' })
    expect(await approval({ toolName: 'posthog-mcp__query-mcp-tool-stats', session: { auth: { current: slackAdmin } } })).toBe('not-applicable')
  })

  it('uses per-user Vercel Connect OAuth for interactive admin sessions', async () => {
    const posthogConnection = (await evaluatePosthog(dynamicCtx(slackAdmin)))!
    const authFn = posthogConnection.auth as (ctx: SessionContext) => Promise<unknown>
    const result = await authFn(sessionCtx(slackAdmin))

    expect(connect).toHaveBeenCalledWith({
      connector: 'posthog/nuxt-com',
      principalType: 'user',
      autoProvision: false,
      tokenParams: { resources: ['https://mcp.posthog.com/mcp'] }
    })
    expect(result).toEqual({
      mockedConnect: true,
      options: {
        connector: 'posthog/nuxt-com',
        principalType: 'user',
        autoProvision: false,
        tokenParams: { resources: ['https://mcp.posthog.com/mcp'] }
      }
    })
  })

  it('uses NUXI_POSTHOG_API_KEY in scheduled runs and fails cleanly when unset', async () => {
    const posthogConnection = (await evaluatePosthog(dynamicCtx(schedulePrincipal)))!
    const authFn = posthogConnection.auth as (ctx: SessionContext) => Promise<{ principalType: string, getToken: () => Promise<{ token: string }> }>
    const scheduleCtx = sessionCtx(schedulePrincipal)

    vi.stubEnv('NUXI_POSTHOG_API_KEY', '')
    const missing = await authFn(scheduleCtx)
    await expect(missing.getToken()).rejects.toThrow('NUXI_POSTHOG_API_KEY is not configured')
    expect(connect).not.toHaveBeenCalled()

    vi.stubEnv('NUXI_POSTHOG_API_KEY', ' phx_test_readonly_key ')
    const configured = await authFn(scheduleCtx)
    await expect(configured.getToken()).resolves.toEqual({ token: 'phx_test_readonly_key' })
    expect(connect).not.toHaveBeenCalled()
  })

  it('includes PostHog instructions for interactive admins and only for schedules with NUXI_POSTHOG_API_KEY', async () => {
    const evaluate = Reflect.get(adminInstructions, Symbol.for('eve.dynamic')) as (ctx: unknown) => Promise<{ content: string } | null>
    const run = (auth: Record<string, unknown>) => evaluate({
      session: { auth: { current: auth } },
      turn: { id: 'turn-1' },
      memo: (_key: unknown, fn: () => unknown) => fn()
    })

    vi.stubEnv('NUXI_POSTHOG_API_KEY', '')
    const slack = await run(slackAdmin)
    expect(slack?.content).toContain(POSTHOG_MCP_INSTRUCTIONS)
    expect(slack?.content).not.toContain('execute-sql')

    const scheduleWithoutKey = await run(schedulePrincipal)
    expect(scheduleWithoutKey?.content).not.toContain(POSTHOG_MCP_INSTRUCTIONS)

    vi.stubEnv('NUXI_POSTHOG_API_KEY', 'phx_test_readonly_key')
    const scheduleWithKey = await run(schedulePrincipal)
    expect(scheduleWithKey?.content).toContain(POSTHOG_MCP_INSTRUCTIONS)
  })
})
