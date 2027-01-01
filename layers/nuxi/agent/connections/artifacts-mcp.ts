import { defineDynamic, defineMcpClientConnection } from 'eve/connections'
import { connect } from '@vercel/connect/eve'
import type { SessionContext } from 'eve/context'
import type { ApprovalPolicy } from 'eve/tools/approval'
import { adminMemoKey, isAdminMode, isAuthenticatedPrincipal } from '../lib/identity/admin-mode.js'
import { resolveContext, type AuthContext } from '../lib/identity/context.js'
import { bareConnectionToolName, capToolOutput } from '../lib/tool-output-cap.js'

const ARTIFACTS_MCP_URL = 'https://nuxt-artifacts.vercel.app/mcp'

/** Web admin, Discord, CLI, and schedule sessions stay strictly read-only. */
const READ_ONLY_TOOLS = [
  'list-artifacts',
  'read-artifact'
] as const

/**
 * Authenticated human full members of the home Slack workspace can create, update, and promote artifacts
 * automatically when requested. `delete-artifact-version` (permanent) and `update-artifact-settings`
 * (visibility changes) remain excluded.
 */
const SLACK_WRITE_TOOLS = [
  'prepare-publishing',
  'get-component-contracts',
  'list-artifacts',
  'read-artifact',
  'create-artifact',
  'update-artifact',
  'promote-artifact-version'
] as const

const READ_ONLY_TOOL_SET = new Set<string>(READ_ONLY_TOOLS)
const SLACK_WRITE_TOOL_SET = new Set<string>(SLACK_WRITE_TOOLS)

export function canWriteArtifacts(auth: AuthContext | null | undefined): boolean {
  if (!isAuthenticatedPrincipal(auth) || auth?.principalType !== 'user') return false
  const ctx = resolveContext(auth)
  return ctx.surface === 'slack' && ctx.person !== null && !ctx.person.isBot
}

export const ARTIFACTS_MCP_READONLY_INSTRUCTIONS = `**Nuxt Artifacts connection (\`artifacts-mcp__*\`, authenticated team only) — read-only:**
- Team workspace at https://nuxt-artifacts.vercel.app for versioned Markdown artifacts: reports, research, plans, specs, comparisons.
- Read-only access on this surface: discover exact schemas via \`eve__search\`, then call \`artifacts-mcp__list-artifacts\` or \`artifacts-mcp__read-artifact\` through \`eve__tool\`.
- Creating, updating, promoting, or changing artifact visibility is disabled on this surface; ask in the team Slack workspace to create or edit artifacts.`

export const ARTIFACTS_MCP_WRITE_INSTRUCTIONS = `**Nuxt Artifacts connection (\`artifacts-mcp__*\`, authenticated Slack team members):**
- Team workspace at https://nuxt-artifacts.vercel.app for versioned Markdown artifacts: reports, research, plans, specs, comparisons. Artifacts you create are owned by Nuxi.
- Use it when a team member asks to save, share, update, or publish a result. Discover exact schemas via \`eve__search\`, then call \`artifacts-mcp__<tool>\` through \`eve__tool\`.
- Always call \`prepare-publishing\` before \`create-artifact\` or \`update-artifact\`; use \`get-component-contracts\` for exact component props.
- To edit an existing artifact, find it with \`list-artifacts\` and \`read-artifact\` first, then \`update-artifact\`. Never create a duplicate.
- Always reply with the artifact link. Changing visibility (\`update-artifact-settings\`) and deleting versions (\`delete-artifact-version\`) are disabled.`

export function artifactsInstructions(auth: AuthContext | null | undefined): string {
  return canWriteArtifacts(auth) ? ARTIFACTS_MCP_WRITE_INSTRUCTIONS : ARTIFACTS_MCP_READONLY_INSTRUCTIONS
}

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

const readOnlyApproval: ApprovalPolicy = async ({ toolName, session }) => {
  if (!(await isAdminMode(session.auth.current))) {
    return { type: 'denied', reason: 'This tool requires an authenticated admin session.' }
  }
  const bare = bareConnectionToolName('artifacts-mcp', toolName)
  if (!READ_ONLY_TOOL_SET.has(bare)) {
    return { type: 'denied', reason: `Artifacts tool "${bare}" is not in the read-only allowlist.` }
  }
  return 'not-applicable'
}

const slackWriteApproval: ApprovalPolicy = async ({ toolName, session }) => {
  const auth = session.auth.current
  if (!(await isAdminMode(auth))) {
    return { type: 'denied', reason: 'This tool requires an authenticated admin session.' }
  }
  const bare = bareConnectionToolName('artifacts-mcp', toolName)
  if (!SLACK_WRITE_TOOL_SET.has(bare)) {
    return { type: 'denied', reason: `Artifacts tool "${bare}" is not allowed on this connection.` }
  }
  if (!READ_ONLY_TOOL_SET.has(bare) && !canWriteArtifacts(auth)) {
    return { type: 'denied', reason: `Artifacts write tool "${bare}" is only available to authenticated Slack team members.` }
  }
  return 'not-applicable'
}

const readOnlyConnection = defineMcpClientConnection({
  url: ARTIFACTS_MCP_URL,
  description: 'Nuxt Artifacts: list and read versioned Markdown artifacts (reports, research, plans, specs) in the team workspace. Read-only; authenticated admin/Discord/schedule sessions only.',
  instanceKey: 'artifacts:readonly',
  tools: { allow: READ_ONLY_TOOLS },
  auth: adminOnlyArtifactsAuth,
  approval: readOnlyApproval,
  toolCall: { toModelOutput: capToolOutput() }
})

const slackWriteConnection = defineMcpClientConnection({
  url: ARTIFACTS_MCP_URL,
  description: 'Nuxt Artifacts: list, read, create, update, and promote versioned Markdown artifacts (reports, research, plans, specs) in the team workspace. Authenticated Slack team members only.',
  instanceKey: 'artifacts:slack-write',
  tools: { allow: SLACK_WRITE_TOOLS },
  auth: adminOnlyArtifactsAuth,
  approval: slackWriteApproval,
  toolCall: { toModelOutput: capToolOutput() }
})

export default defineDynamic(async (ctx) => {
  const auth = ctx.session.auth.current
  if (!isAuthenticatedPrincipal(auth)) return null
  if (!(await ctx.memo(adminMemoKey(ctx.turn?.id, auth), () => isAdminMode(auth)))) return null
  return canWriteArtifacts(auth) ? slackWriteConnection : readOnlyConnection
})
