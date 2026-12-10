import { mcpAdmin } from '@nuxtjs/mcp-toolkit/servers'
import { defineHandler } from 'nuxt/server'

/** The admin MCP tools each scope unlocks, read from the tools' own `scopes`, for the consent page. */
export default defineHandler(async (event) => {
  await requireAdminUserSession(event)
  return mcpAdmin.oauth?.scopes ?? {}
})
