import { mcpAdmin } from '@nuxtjs/mcp-toolkit/servers'

export default defineEventHandler(async (event) => {
  await requireAdminUserSession(event)

  // No credentials: MCP clients sign in with GitHub through the endpoint's OAuth flow.
  const name = 'nuxt-admin'
  const url = mcpAdmin.oauth?.metadata.resource
  if (!url) throw createError({ statusCode: 500, statusMessage: 'The admin MCP server has no OAuth configuration.' })
  const json = { type: 'http' as const, url }

  const cursorConfig = Buffer.from(JSON.stringify(json)).toString('base64')

  return {
    name,
    url,
    json,
    deeplinks: {
      cursor: `cursor://anysphere.cursor-deeplink/mcp/install?name=${encodeURIComponent(name)}&config=${encodeURIComponent(cursorConfig)}`,
      vscode: `vscode:mcp/install?${encodeURIComponent(JSON.stringify({ name, ...json }))}`
    },
    claudeCode: `claude mcp add --transport http ${name} ${url}`
  }
})
