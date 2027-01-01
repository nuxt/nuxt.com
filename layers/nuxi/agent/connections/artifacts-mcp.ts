import { defineDynamic, defineMcpClientConnection } from 'eve/connections'
import { connect } from '@vercel/connect/eve'
import type { SessionContext } from 'eve/context'
import type { ApprovalPolicy } from 'eve/tools/approval'
import { adminMemoKey, isAdminMode, isAuthenticatedPrincipal } from '../lib/identity/admin-mode.js'
import { bareConnectionToolName, capToolOutput } from '../lib/tool-output-cap.js'

const ARTIFACTS_MCP_URL = 'https://nuxt-artifacts.vercel.app/mcp'

/** Read-only least-privilege surface: creation, edits, settings, promotion, and deletion stay excluded. */
const ALLOWED_TOOLS = [
  'list-artifacts',
  'read-artifact'
] as const

const ALLOWED_TOOL_SET = new Set<string>(ALLOWED_TOOLS)

export const ARTIFACTS_MCP_INSTRUCTIONS = `**Nuxt Artifacts connection (\`artifacts-mcp__*\`, authenticated team only) — read-only:**
- Team workspace at https://nuxt-artifacts.vercel.app for versioned Markdown artifacts: reports, research, plans, specs, comparisons.
- Read-only access: discover exact schemas via \`eve__search\`, then call \`artifacts-mcp__list-artifacts\` or \`artifacts-mcp__read-artifact\` through \`eve__tool\`.
- Creating, updating, promoting, or changing artifact visibility is disabled on this connection.`

async function adminOnlyArtifactsAuth(ctx: SessionContext) {
  if (!(await isAdminMode(ctx.session.auth.current))) {
    return {
      principalType: 'app' as const,
      async getToken(): Promise<never> {
        console.warn('[nuxi:artifacts-mcp] blocked non-admin access')
        throw new Error('This tool is not available in the current session.')
      }
    }
  }

  return connect({
    connector: 'nuxt-artifacts.vercel.app/nuxi',
    principalType: 'app',
    autoProvision: false,
    // Without a resource, Artifacts issues an opaque token that /mcp rejects with 401.
    tokenParams: { resources: [ARTIFACTS_MCP_URL] }
  })
}

const artifactsApproval: ApprovalPolicy = async ({ toolName, session }) => {
  if (!(await isAdminMode(session.auth.current))) {
    return { type: 'denied', reason: 'This tool requires an authenticated admin session.' }
  }
  const bare = bareConnectionToolName('artifacts-mcp', toolName)
  if (!ALLOWED_TOOL_SET.has(bare)) {
    return { type: 'denied', reason: `Artifacts tool "${bare}" is not in the read-only allowlist.` }
  }
  return 'not-applicable'
}

const artifactsConnection = defineMcpClientConnection({
  url: ARTIFACTS_MCP_URL,
  description: 'Nuxt Artifacts: list and read versioned Markdown artifacts (reports, research, plans, specs) in the team workspace. Read-only; authenticated admin/Slack/Discord/schedule sessions only.',
  instanceKey: 'artifacts:readonly',
  tools: { allow: ALLOWED_TOOLS },
  auth: adminOnlyArtifactsAuth,
  approval: artifactsApproval,
  toolCall: { toModelOutput: capToolOutput() }
})

export default defineDynamic(async (ctx) => {
  const auth = ctx.session.auth.current
  if (!isAuthenticatedPrincipal(auth)) return null
  if (!(await ctx.memo(adminMemoKey(ctx.turn?.id, auth), () => isAdminMode(auth)))) return null
  return artifactsConnection
})
