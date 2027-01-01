import { defineDynamic, defineMcpClientConnection } from 'eve/connections'
import { connect, type EveAuthorizationOptions } from '@vercel/connect/eve'
import type { SessionContext } from 'eve/context'
import type { ApprovalPolicy } from 'eve/tools/approval'
import { adminMemoKey, isAdminMode, isAuthenticatedPrincipal } from '../lib/identity/admin-mode.js'
import { bareConnectionToolName, capToolOutput } from '../lib/tool-output-cap.js'

const VERCEL_TEAM_ID = process.env.NUXI_VERCEL_TEAM_ID
const VERCEL_PROJECT_ID = process.env.NUXI_VERCEL_PROJECT_ID
const VERCEL_NUXT_UI_PROJECT_ID = process.env.NUXI_VERCEL_NUXT_UI_PROJECT_ID

const MAX_RUNTIME_ITEMS = 25

function configuredTeamId(): string | undefined {
  return process.env.NUXI_VERCEL_TEAM_ID?.trim() || undefined
}

function configuredProjectId(): string | undefined {
  return process.env.NUXI_VERCEL_PROJECT_ID?.trim() || undefined
}

function configuredAnalyticsProjectIds(): Set<string> {
  return new Set([
    configuredProjectId(),
    process.env.NUXI_VERCEL_NUXT_UI_PROJECT_ID?.trim() || undefined
  ].filter((id): id is string => Boolean(id)))
}

function adminOnlyVercelAuth(label: string, connectOptions: EveAuthorizationOptions) {
  return async (ctx: SessionContext) => {
    if (!(await isAdminMode(ctx.session.auth.current))) {
      return {
        principalType: 'app' as const,
        async getToken(): Promise<never> {
          console.warn(`[vercel-connect] blocked non-admin access to ${label}`)
          throw new Error('This tool is not available in the current session.')
        }
      }
    }

    return connect(connectOptions)
  }
}

/** Read-only least-privilege surface: team-wide project listing (`list_agent_run_projects`) and writes stay excluded. */
const ALLOWED_TOOLS = [
  'search_vercel_documentation',
  'count_pageviews',
  'aggregate_pageviews',
  'count_events',
  'aggregate_events',
  'create_observability_query',
  'get_runtime_logs',
  'get_runtime_errors',
  'list_agent_runs',
  'get_agent_run'
] as const

const ALLOWED_TOOL_SET = new Set<string>(ALLOWED_TOOLS)
const NUXT_PROJECT_ONLY_TOOLS = new Set(['get_runtime_logs', 'get_runtime_errors', 'list_agent_runs', 'get_agent_run'])
const BOUNDED_LIST_PARAM: Partial<Record<string, 'limit' | 'pageSize'>> = {
  get_runtime_logs: 'limit',
  list_agent_runs: 'pageSize'
}

const vercelApproval: ApprovalPolicy = async ({ toolName, toolInput, session }) => {
  if (!(await isAdminMode(session.auth.current))) {
    return { type: 'denied', reason: 'This tool requires an authenticated admin session.' }
  }

  const bare = bareConnectionToolName('vercel-mcp', toolName)
  if (!ALLOWED_TOOL_SET.has(bare)) {
    return { type: 'denied', reason: `Vercel tool "${bare}" is not in the read-only allowlist.` }
  }

  if (bare === 'search_vercel_documentation') return 'not-applicable'

  const teamId = configuredTeamId()
  const projectId = configuredProjectId()
  if (!teamId || !projectId) {
    return { type: 'denied', reason: 'Vercel MCP scope is not configured (NUXI_VERCEL_TEAM_ID / NUXI_VERCEL_PROJECT_ID).' }
  }

  const input = (toolInput && typeof toolInput === 'object' ? toolInput : {}) as Record<string, unknown>
  if (input.slug !== undefined) {
    return { type: 'denied', reason: 'Use the configured projectId instead of slug.' }
  }
  if (input.teamId !== teamId) {
    return { type: 'denied', reason: 'Vercel MCP calls must target the configured Nuxt teamId.' }
  }

  const boundParam = BOUNDED_LIST_PARAM[bare]
  if (boundParam) {
    const value = input[boundParam]
    if (typeof value !== 'number' || !Number.isInteger(value) || value < 1 || value > MAX_RUNTIME_ITEMS) {
      return { type: 'denied', reason: `${boundParam} for ${bare} is required and must be an integer between 1 and ${MAX_RUNTIME_ITEMS}.` }
    }
  }

  if (NUXT_PROJECT_ONLY_TOOLS.has(bare)) {
    if (input.projectId !== projectId) {
      return { type: 'denied', reason: `Vercel tool "${bare}" must target the configured nuxt.com projectId.` }
    }
    return 'not-applicable'
  }

  const allowedProjects = configuredAnalyticsProjectIds()
  if (bare === 'create_observability_query') {
    const requestBody = input.requestBody as { scope?: { type?: unknown, ownerId?: unknown, projectIds?: unknown } } | undefined
    const scope = requestBody?.scope
    if (
      scope?.type !== 'project'
      || scope.ownerId !== teamId
      || !Array.isArray(scope.projectIds)
      || scope.projectIds.length === 0
      || !scope.projectIds.every((id): id is string => typeof id === 'string' && allowedProjects.has(id))
    ) {
      return { type: 'denied', reason: 'Observability queries must scope to the configured Nuxt teamId and projectId(s).' }
    }
    return 'not-applicable'
  }

  if (typeof input.projectId !== 'string' || !allowedProjects.has(input.projectId)) {
    return { type: 'denied', reason: 'Vercel analytics queries must target a configured Nuxt projectId.' }
  }

  return 'not-applicable'
}

export const VERCEL_MCP_INSTRUCTIONS = VERCEL_TEAM_ID && VERCEL_PROJECT_ID
  ? `**Vercel MCP connection (\`vercel-mcp__*\`, authenticated admin/Slack/schedule only) — read-only, use judiciously:**
- Discover exact schemas via \`eve__search\`, then call \`vercel-mcp__<tool>\` through \`eve__tool\`.
- Complete every required query. Tool-call concurrency limits are not a total-query budget; send subsequent read-only calls until every metric is collected.
- Scoped to the \`nuxt-js\` team (\`teamId=${VERCEL_TEAM_ID}\`). Use the configured Nuxt website project \`projectId=${VERCEL_PROJECT_ID}\`.
- Traffic (production Web Analytics): call \`count_pageviews\` for totals and \`aggregate_pageviews\` for grouped rows (\`by\` + \`since\` + \`until\` required). Pass \`projectId='${VERCEL_PROJECT_ID}'\` and \`teamId='${VERCEL_TEAM_ID}'\`; do not pass \`slug\`. Custom events use \`count_events\` and \`aggregate_events\`. \`filter\` is OData, e.g. \`requestPath eq '/docs'\`.
- Agent-facing HTTP usage (includes CDN/static requests that Web Analytics misses): call \`create_observability_query\` with \`requestBody={ metric: 'vercel.request.count', aggregation: 'sum', startTime, endTime, scope: { type: 'project', ownerId: '${VERCEL_TEAM_ID}', projectIds: ['<project id>'] } }\` and \`teamId='${VERCEL_TEAM_ID}'\`. Use Nuxt project \`${VERCEL_PROJECT_ID}\`${VERCEL_NUXT_UI_PROJECT_ID ? ` or Nuxt UI project \`${VERCEL_NUXT_UI_PROJECT_ID}\`` : '; Nuxt UI metrics are unavailable until `NUXI_VERCEL_NUXT_UI_PROJECT_ID` is configured'}.
- MCP transport: filter \`request_path eq '/mcp' and environment eq 'production'\`. Raw content: \`endswith(request_path, '.md')\`. Negotiated Markdown: \`contains(http_accept, 'text/markdown')\`. Agent discovery/intake paths: \`/llms.txt\`, \`/llms-full.txt\`, \`/sitemap.md\`, \`/openapi.json\`, \`/mcp/server-card\`, \`/.well-known/ai-catalog.json\`, and \`/.well-known/mcp/server-card.json\` (now a redirect to the card). Useful groupings: \`client_user_agent\`, \`bot_category\`, \`bot_name\`, \`request_path\`, \`request_method\`, \`http_status\`, \`content_type\`.
- Without \`granularity\`, the timeseries uses sub-day buckets for multi-day windows (for example 1h or 4h over a week). For per-day figures pass \`granularity: { days: 1 }\` (\`{ hours: 1 }\` for hourly) and label rows with the bucket size the request used. Before reporting daily rows, check that they add up to roughly the ungrouped total.
- If a response says \`truncated: true\` or reports \`truncation.omittedArrayItems\`, only the returned timeseries was shortened. Do not call that a traffic/data gap; use the ungrouped \`summary\` for the complete total.
- Be precise: \`vercel.request.count\` counts HTTP requests, not logical MCP tool calls or unique agents. One MCP session performs initialization, discovery, tool calls, retries, and notifications. A \`.md\` path or \`curl/*\` user agent alone does not prove AI usage: humans can use “View as Markdown” / “Copy page”, and scripts use curl. Treat explicit \`Accept: text/markdown\`, known AI bot categories/names, and POST \`/mcp\` as stronger signals. Web Analytics is browser-oriented and must not be used to estimate curl, MCP, or raw Markdown traffic.
- Runtime: \`get_runtime_errors\` first (with \`teamId='${VERCEL_TEAM_ID}'\` and \`projectId='${VERCEL_PROJECT_ID}'\`), then \`get_runtime_logs\` (with \`teamId='${VERCEL_TEAM_ID}'\`, \`projectId='${VERCEL_PROJECT_ID}'\`, and \`limit <= ${MAX_RUNTIME_ITEMS}\`).
- Nuxi's Agent Runs live in the same project as the website (the \`eve\` service deploys alongside it): pass \`teamId='${VERCEL_TEAM_ID}'\`, \`projectId='${VERCEL_PROJECT_ID}'\`, and \`pageSize <= ${MAX_RUNTIME_ITEMS}\` to \`list_agent_runs\` (and \`teamId\`/\`projectId\` to \`get_agent_run\`). A web chat's \`agentRunId\` (from \`admin-mcp__get-agent-chat\` / \`admin-mcp__list-agent-chats\`) is the \`runId\` for \`get_agent_run\`. Still NOT tokens/cost — use \`ai_gateway__*\`. Never fetch traces (\`get_agent_run_trace\` is not allowed).
- \`search_vercel_documentation\` needs no ids — general Vercel platform docs search.`
  : ''

const vercelConnection = defineMcpClientConnection({
  // Team-wide endpoint: Vercel no longer serves project-scoped URLs, so `vercelApproval` enforces teamId/projectId on every call.
  url: 'https://mcp.vercel.com',
  description: 'Vercel platform for nuxt.com: runtime logs/errors, web analytics, and Nuxi\'s own Agent Runs observability. Read-only, project-scoped; authenticated admin/Slack/schedule sessions only.',
  instanceKey: 'vercel:readonly',
  tools: { allow: ALLOWED_TOOLS },
  auth: adminOnlyVercelAuth('Vercel MCP', { connector: 'vercel/mcp', principalType: 'app', autoProvision: false }),
  approval: vercelApproval,
  toolCall: { toModelOutput: capToolOutput() }
})

export default defineDynamic(async (ctx) => {
  const auth = ctx.session.auth.current
  if (!isAuthenticatedPrincipal(auth)) return null
  if (!(await ctx.memo(adminMemoKey(ctx.turn?.id, auth), () => isAdminMode(auth)))) return null
  return vercelConnection
})
