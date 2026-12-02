import mcpAdmin from '#mcp/mcp-admin/handler'

/** The admin MCP tools each scope unlocks, read from the tools' own `scopes`, for the consent page. */
export default defineEventHandler(async (event) => {
  await requireAdminUserSession(event)
  return mcpAdmin.oauth?.scopes ?? {}
})
