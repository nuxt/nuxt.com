/**
 * What each admin MCP scope lets a client do, for the consent page. The tools declare the scopes
 * they need, and the server advertises them (`mcpAdmin.oauth.metadata` in `server/utils/auth.ts`).
 */
export const MCP_OAUTH_SCOPES = {
  'admin:analytics': 'Read docs feedback, agent usage and votes, Google Search Console and Core Web Vitals data',
  'admin:chats': 'Read web chat transcripts shared with admins or made public',
  'admin:templates': 'Read template check results and start template checks on Vercel Sandbox'
} as const

export type McpOAuthScope = keyof typeof MCP_OAUTH_SCOPES

export const MCP_OAUTH_SCOPE_LIST = Object.keys(MCP_OAUTH_SCOPES) as McpOAuthScope[]
