import { afterEach, beforeEach, describe, expect, it, vi } from 'vitest'
import type { SessionContext } from 'eve/context'
import { connect } from '@vercel/connect/eve'
import githubActionsConnection, { GITHUB_ACTIONS_MCP_INSTRUCTIONS } from '../../layers/nuxi/agent/connections/github-actions-mcp'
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

const slackUser = {
  issuer: 'slack:T123',
  principalId: 'slack:T123:U1',
  principalType: 'user',
  attributes: { user_id: 'U1', author_type: 'user' }
}

describe('github-actions-mcp connection', () => {
  beforeEach(() => {
    vi.stubEnv('GLOBAL_CONFIG', 'https://edge-config.vercel.com/ecfg_test?token=test')
    vi.mocked(connect).mockClear()
  })

  afterEach(() => {
    vi.unstubAllEnvs()
    vi.restoreAllMocks()
  })

  it('reaches only the read-only Actions toolset of the GitHub MCP server', () => {
    expect(githubActionsConnection.url).toBe('https://api.githubcopilot.com/mcp/x/actions/readonly')
    expect(githubActionsConnection.headers).toEqual({ 'X-MCP-Readonly': 'true' })
    expect(githubActionsConnection.tools?.allow).toEqual(['actions_list', 'actions_get', 'get_job_logs'])
    expect(githubActionsConnection.tools?.allow).not.toContain('actions_run_trigger')
  })

  it('blocks non-admin callers before reaching GitHub', async () => {
    const warn = vi.spyOn(console, 'warn').mockImplementation(() => {})
    const authFn = githubActionsConnection.auth as (ctx: SessionContext) => Promise<{ principalType: string, getToken: () => Promise<unknown> }>
    const provider = await authFn(sessionCtx({ issuer: 'nuxt.com', principalId: 'anon', principalType: 'anonymous' }))

    await expect(provider.getToken()).rejects.toThrow('This tool is not available in the current session.')
    expect(connect).not.toHaveBeenCalled()
    expect(warn).toHaveBeenCalledWith('[nuxi:github-actions-mcp] blocked non-admin access')
  })

  it('reads with the caller\'s own GitHub token through the nuxi-code App', async () => {
    const authFn = githubActionsConnection.auth as (ctx: SessionContext) => Promise<unknown>
    await authFn(sessionCtx(slackUser))

    expect(connect).toHaveBeenCalledWith({ connector: 'github/nuxi-code', principalType: 'user', autoProvision: false })
  })

  it('reads with the App\'s token, narrowed to Actions read, when no person drives the turn', async () => {
    const authFn = githubActionsConnection.auth as (ctx: SessionContext) => Promise<unknown>
    await authFn(sessionCtx({ principalId: 'eve:app', principalType: 'runtime' }))

    expect(connect).toHaveBeenCalledWith({
      connector: 'github/nuxi-code',
      principalType: 'app',
      autoProvision: false,
      tokenParams: {
        authorizationDetails: [{ type: 'github_app_installation', org: 'nuxt', permissions: ['actions:read', 'metadata:read'] }]
      }
    })
  })

  it('adds its instructions to admin turns only', async () => {
    const evaluate = Reflect.get(adminInstructions, Symbol.for('eve.dynamic')) as (ctx: unknown) => Promise<{ content: string } | null>
    const run = (auth: Record<string, unknown>) => evaluate({
      session: { auth: { current: auth } },
      turn: { id: 'turn-1' },
      memo: (_key: unknown, fn: () => unknown) => fn()
    })

    expect((await run(slackUser))?.content).toContain(GITHUB_ACTIONS_MCP_INSTRUCTIONS)
    expect((await run({ principalId: 'eve:app', principalType: 'runtime' }))?.content).toContain(GITHUB_ACTIONS_MCP_INSTRUCTIONS)
    expect(await run({ issuer: 'nuxt.com', principalId: 'anon', principalType: 'anonymous' })).toBeNull()
  })
})
