import { createMcpHandler, defineMcpTool } from '@nuxtjs/mcp-toolkit/server'
import { createMcpTestClient, textOf } from '@nuxtjs/mcp-toolkit/testing'
import { afterAll, describe, expect, it, vi } from 'vitest'

const SERVICE_TOKEN = 'nuxi-service-token-0123456789abcdef'
const isMcpAdmin = vi.fn(async () => false)
vi.stubGlobal('useRuntimeConfig', () => ({ mcpAdminToken: SERVICE_TOKEN }))
vi.stubGlobal('isMcpAdmin', isMcpAdmin)
vi.stubGlobal('getUserSession', async () => ({}))
vi.stubGlobal('mcpPostHogClient', { capture: () => {} })
// The Nuxt wrapper derives the token key from `appSecret`, which unit tests don't boot.
vi.mock('@nuxtjs/mcp-toolkit/oauth/accounts', async () => {
  const { accounts } = await import('nitro-mcp-toolkit/oauth/accounts')
  return { accounts: (options: Parameters<typeof accounts>[0]) => accounts({ ...options, secret: 'test-secret-test-secret-test-secret-0123' }) }
})
afterAll(() => {
  vi.unstubAllGlobals()
})

const adminServer = (await import('../../server/mcp-admin/index')).default
const handler = createMcpHandler({
  ...adminServer,
  oauth: { ...adminServer.oauth, resource: 'http://localhost/mcp/admin' },
  tools: [defineMcpTool({ name: 'whoami', scopes: ['admin:templates'], handler: event => JSON.stringify(event.context.oauth) })]
} as never)

async function call(token: string) {
  const client = await createMcpTestClient(handler, { headers: { authorization: `Bearer ${token}` } })
  try {
    return await client.callTool({ name: 'whoami', arguments: {} })
  } finally {
    await client.close()
  }
}

describe('admin MCP service token', () => {
  it('lets the Nuxi agent call scoped admin tools without a user account', async () => {
    const result = await call(SERVICE_TOKEN)
    expect(result.isError, textOf(result)).not.toBe(true)
    expect(JSON.parse(textOf(result))).toMatchObject({ sub: 'service:nuxi' })
    expect(isMcpAdmin).not.toHaveBeenCalled()
  })

  it('refuses any other bearer token', async () => {
    await expect(call(`${SERVICE_TOKEN}x`)).rejects.toThrow(/401|Unauthorized/i)
  })
})
