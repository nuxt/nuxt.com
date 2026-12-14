import { defineDynamic, defineInstructions } from 'eve/instructions'
import { ADMIN_MCP_INSTRUCTIONS } from '../connections/admin-mcp.js'
import { ARTIFACTS_MCP_INSTRUCTIONS } from '../connections/artifacts-mcp.js'
import { GITHUB_ACTIONS_MCP_INSTRUCTIONS } from '../connections/github-actions-mcp.js'
import { POSTHOG_MCP_INSTRUCTIONS } from '../connections/posthog-mcp.js'
import { VERCEL_MCP_INSTRUCTIONS } from '../connections/vercel-mcp.js'
import { canUseGithubTools } from '../lib/github.js'
import { isAdminMode } from '../lib/identity/admin-mode.js'
import { resolveContext } from '../lib/identity/context.js'
import { CODER_INSTRUCTIONS } from '../subagents/coder/agent.js'
import { AI_GATEWAY_INSTRUCTIONS } from '../tools/ai-gateway.js'

/**
 * Only when the current turn is authorized. Memoized per turn: on Discord, `isAdminMode` reads
 * Global Config, and eve runs this before every model call.
 */
export default defineDynamic(async (ctx) => {
  const auth = ctx.session.auth.current
  const access = await ctx.memo(ctx.turn?.id ?? null, async () => {
    const admin = await isAdminMode(auth)
    return { admin, coder: admin && await canUseGithubTools(auth) }
  })
  if (!access.admin) return null
  const includePosthog = resolveContext(auth).surface !== 'schedule' || Boolean(process.env.NUXI_POSTHOG_API_KEY?.trim())
  const content = [
    ADMIN_MCP_INSTRUCTIONS,
    VERCEL_MCP_INSTRUCTIONS,
    includePosthog && POSTHOG_MCP_INSTRUCTIONS,
    AI_GATEWAY_INSTRUCTIONS,
    GITHUB_ACTIONS_MCP_INSTRUCTIONS,
    ARTIFACTS_MCP_INSTRUCTIONS,
    access.coder && CODER_INSTRUCTIONS
  ]
    .filter(Boolean)
    .join('\n\n')
  return defineInstructions({ content })
})
