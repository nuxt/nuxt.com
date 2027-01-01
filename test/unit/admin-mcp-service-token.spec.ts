import { createMcpHandler, defineMcpTool } from '@nuxtjs/mcp-toolkit/server'
import { createMcpTestClient, textOf } from '@nuxtjs/mcp-toolkit/testing'
import { afterAll, beforeEach, describe, expect, it, vi } from 'vitest'

const SERVICE_TOKEN = 'nuxi-service-token-0123456789abcdef'
// Stands in for a token a team member gets by signing in with GitHub, whose `sub` is their user ID.
const ADMIN_TOKEN = 'human-admin-token-0123456789abcdef'
const ADMIN_SUB = '904724'
const isMcpAdmin = vi.fn(async (sub: string) => sub === ADMIN_SUB)
const capture = vi.fn()
vi.stubGlobal('useRuntimeConfig', () => ({ mcpAdminToken: SERVICE_TOKEN }))
vi.stubGlobal('isMcpAdmin', isMcpAdmin)
vi.stubGlobal('getUserSession', async () => ({}))
vi.stubGlobal('mcpPostHogClient', { capture })
// The Nuxt wrapper derives the token key from `appSecret`, which unit tests don't boot.
vi.mock('@nuxtjs/mcp-toolkit/oauth/accounts', async () => {
  const { accounts } = await import('nitro-mcp-toolkit/oauth/accounts')
  return {
    accounts: (options: Parameters<typeof accounts>[0]) => accounts({
      ...options,
      secret: 'test-secret-test-secret-test-secret-0123',
      serviceTokens: [...options.serviceTokens ?? [], { token: ADMIN_TOKEN, claims: { sub: ADMIN_SUB, scope: 'admin:templates' } }]
    })
  }
})
afterAll(() => {
  vi.unstubAllGlobals()
})

const adminServer = (await import('../../server/mcp-admin/index')).default
const handler = createMcpHandler({
  ...adminServer,
  oauth: { ...adminServer.oauth, resource: 'http://localhost/mcp/admin' },
  tools: [
    defineMcpTool({ name: 'whoami', scopes: ['admin:templates'], handler: event => JSON.stringify(event.context.oauth) }),
    defineMcpTool({ name: 'write-check', scopes: ['admin:templates:write'], handler: () => 'started' })
  ]
} as never)

async function call(token: string, name = 'whoami') {
  const client = await createMcpTestClient(handler, { headers: { authorization: `Bearer ${token}` } })
  try {
    return await client.callTool({ name, arguments: {} })
  } finally {
    await client.close()
  }
}

describe('admin MCP service token', () => {
  beforeEach(() => {
    capture.mockClear()
    isMcpAdmin.mockClear()
  })

  it('lets the Nuxi agent call read-only scoped admin tools without a user account', async () => {
    const result = await call(SERVICE_TOKEN)
    expect(result.isError, textOf(result)).not.toBe(true)
    const oauth = JSON.parse(textOf(result))
    expect(oauth).toMatchObject({ sub: 'service:nuxi' })
    expect(oauth.scope.split(' ')).not.toContain('admin:templates:write')
    expect(isMcpAdmin).not.toHaveBeenCalled()
  })

  it('refuses write-scoped tools (such as start-template-checks) for the Nuxi service token', async () => {
    await expect(call(SERVICE_TOKEN, 'write-check')).rejects.toThrow(/Insufficient scope/i)
  })

  it('refuses any other bearer token', async () => {
    await expect(call(`${SERVICE_TOKEN}x`)).rejects.toThrow(/401|Unauthorized/i)
  })

  async function toolCallEvent(token: string) {
    const result = await call(token)
    expect(result.isError, textOf(result)).not.toBe(true)
    await vi.waitFor(() => expect(capture).toHaveBeenCalledWith(expect.objectContaining({ event: '$mcp_tool_call' })))
    return capture.mock.calls.map(([message]) => message).find(message => message.event === '$mcp_tool_call')
  }

  it('marks a team member\'s tool calls in PostHog as internal, without personal data', async () => {
    const message = await toolCallEvent(ADMIN_TOKEN)
    expect(message.distinctId).toBe(ADMIN_SUB)
    expect(message.properties.$set).toEqual({ $internal_or_test_user: true })
    expect(message.properties).not.toHaveProperty('$process_person_profile')
  })

  it('keeps the Nuxi agent\'s tool calls in PostHog anonymous', async () => {
    const message = await toolCallEvent(SERVICE_TOKEN)
    expect(message.distinctId).toMatch(/^ses_/)
    expect(message.properties).not.toHaveProperty('$set')
    expect(message.properties.$process_person_profile).toBe(false)
  })
})
