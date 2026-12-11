import { afterEach, beforeEach, describe, expect, it, vi } from 'vitest'
import type { SessionContext } from 'eve/context'
import { connect } from '@vercel/connect/eve'
import posthogConnection, { POSTHOG_MCP_INSTRUCTIONS } from '../../layers/nuxi/agent/connections/posthog-mcp'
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

function sessionCtx(auth: Record<string, unknown> | null): SessionContext {
  return { session: { auth: { current: auth } } } as unknown as SessionContext
}

describe('posthog-mcp connection', () => {
  beforeEach(() => {
    vi.stubEnv('GLOBAL_CONFIG', 'https://edge-config.vercel.com/ecfg_test?token=test')
    vi.mocked(connect).mockClear()
  })

  afterEach(() => {
    vi.unstubAllEnvs()
    vi.restoreAllMocks()
  })

  it('requests only the allow-listed read-only tools in the MCP URL', () => {
    const url = new URL(posthogConnection.url)
    expect(`${url.origin}${url.pathname}`).toBe('https://mcp.posthog.com/mcp')
    const queryTools = url.searchParams.get('tools')?.split(',') ?? []
    expect(queryTools).toEqual(posthogConnection.tools?.allow)
    expect(queryTools).toContain('query-mcp-tool-stats')
    expect(queryTools).toContain('query-mcp-missing-capabilities')
    expect(queryTools).not.toContain('switch-project')
    expect(queryTools).not.toContain('mcp-analytics-sessions-generate-intent')
  })

  it('enforces read-only headers and attaches org/project headers only when configured', () => {
    const resolveHeaders = posthogConnection.headers as (ctx: SessionContext) => Record<string, string>
    vi.stubEnv('NUXI_POSTHOG_ORGANIZATION_ID', '')
    vi.stubEnv('NUXI_POSTHOG_PROJECT_ID', '')
    expect(resolveHeaders(sessionCtx(null))).toEqual({
      'x-posthog-mcp-mode': 'tools',
      'x-posthog-read-only': 'true'
    })

    vi.stubEnv('NUXI_POSTHOG_ORGANIZATION_ID', ' org-123 ')
    vi.stubEnv('NUXI_POSTHOG_PROJECT_ID', ' 392831 ')
    expect(resolveHeaders(sessionCtx(null))).toEqual({
      'x-posthog-mcp-mode': 'tools',
      'x-posthog-read-only': 'true',
      'x-posthog-organization-id': 'org-123',
      'x-posthog-project-id': '392831'
    })
  })

  it('blocks non-admin callers before reaching PostHog', async () => {
    const warn = vi.spyOn(console, 'warn').mockImplementation(() => {})
    const authFn = posthogConnection.auth as (ctx: SessionContext) => Promise<{ principalType: string, getToken: () => Promise<unknown> }>
    const provider = await authFn(sessionCtx({ issuer: 'nuxt.com', principalId: 'anon', principalType: 'anonymous' }))

    await expect(provider.getToken()).rejects.toThrow('This tool is not available in the current session.')
    expect(connect).not.toHaveBeenCalled()
    expect(warn).toHaveBeenCalledWith('[nuxi:posthog-mcp] blocked non-admin access')
  })

  it('uses per-user Vercel Connect OAuth for interactive admin sessions', async () => {
    const authFn = posthogConnection.auth as (ctx: SessionContext) => Promise<unknown>
    const result = await authFn(sessionCtx({
      issuer: 'slack:T123',
      principalId: 'slack:T123:U1',
      principalType: 'user',
      attributes: { user_id: 'U1', author_type: 'user' }
    }))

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
    const authFn = posthogConnection.auth as (ctx: SessionContext) => Promise<{ principalType: string, getToken: () => Promise<{ token: string }> }>
    const scheduleCtx = sessionCtx({ principalId: 'eve:app', principalType: 'runtime' })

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
    const slack = await run({
      issuer: 'slack:T123',
      principalId: 'slack:T123:U1',
      principalType: 'user',
      attributes: { user_id: 'U1', author_type: 'user' }
    })
    expect(slack?.content).toContain(POSTHOG_MCP_INSTRUCTIONS)

    const scheduleWithoutKey = await run({ principalId: 'eve:app', principalType: 'runtime' })
    expect(scheduleWithoutKey?.content).not.toContain(POSTHOG_MCP_INSTRUCTIONS)

    vi.stubEnv('NUXI_POSTHOG_API_KEY', 'phx_test_readonly_key')
    const scheduleWithKey = await run({ principalId: 'eve:app', principalType: 'runtime' })
    expect(scheduleWithKey?.content).toContain(POSTHOG_MCP_INSTRUCTIONS)
  })
})
