/**
 * What each admin MCP scope lets a client do, for the consent page. The tools declare the scopes
 * they need, and the server advertises them (`server/mcp-admin/index.ts`).
 */
export const MCP_OAUTH_SCOPES = {
  'admin:analytics': 'Read docs feedback, agent usage and votes, Google Search Console and Core Web Vitals data',
  'admin:chats': 'Read web chat transcripts shared with admins or made public',
  'admin:templates': 'Read template check results',
  'admin:templates:write': 'Start template checks on Vercel Sandbox'
} as const

export type McpOAuthScope = keyof typeof MCP_OAUTH_SCOPES

export const MCP_OAUTH_SCOPE_LIST = Object.keys(MCP_OAUTH_SCOPES) as McpOAuthScope[]

/** Read-only scopes granted to Nuxi's service token (`NUXT_MCP_ADMIN_TOKEN`). */
export const MCP_OAUTH_READ_ONLY_SCOPES = [
  'admin:analytics',
  'admin:chats',
  'admin:templates'
] as const satisfies readonly McpOAuthScope[]
