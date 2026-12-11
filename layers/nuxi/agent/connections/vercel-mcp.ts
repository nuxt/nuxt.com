import { defineMcpClientConnection } from 'eve/connections'
import { connect, type EveAuthorizationOptions } from '@vercel/connect/eve'
import type { SessionContext } from 'eve/context'
import { isAdminMode } from '../lib/identity/admin-mode.js'

const VERCEL_TEAM_ID = process.env.NUXI_VERCEL_TEAM_ID
const VERCEL_PROJECT_ID = process.env.NUXI_VERCEL_PROJECT_ID
const VERCEL_NUXT_UI_PROJECT_ID = process.env.NUXI_VERCEL_NUXT_UI_PROJECT_ID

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

const ALLOWED_TOOLS = [
  'search_vercel_documentation',
  'count_pageviews',
  'aggregate_pageviews',
  'count_events',
  'aggregate_events',
  'create_observability_query',
  'get_runtime_logs',
  'get_runtime_errors',
  'list_agent_run_projects',
  'list_agent_runs',
  'get_agent_run'
] as const

export const VERCEL_MCP_INSTRUCTIONS = VERCEL_TEAM_ID && VERCEL_PROJECT_ID
  ? `**Vercel MCP connection (\`vercel-mcp__*\`, admin/Slack/schedule only) — read-only, use judiciously:**
- Discover exact schemas via \`connection_search\`, then call \`vercel-mcp__<tool>\`.
- Complete every required query. Tool-call concurrency limits are not a total-query budget; send subsequent read-only calls until every metric is collected.
- Scoped to the \`nuxt-js\` team (\`teamId=${VERCEL_TEAM_ID}\`). Use the configured Nuxt website project \`projectId=${VERCEL_PROJECT_ID}\`.
- Traffic (production Web Analytics): call \`count_pageviews\` for totals and \`aggregate_pageviews\` for grouped rows (\`by\` + \`since\` + \`until\` required). Pass \`projectId='${VERCEL_PROJECT_ID}'\` and \`teamId='${VERCEL_TEAM_ID}'\`; do not pass \`slug\`. Custom events use \`count_events\` and \`aggregate_events\`. \`filter\` is OData, e.g. \`requestPath eq '/docs'\`.
- Agent-facing HTTP usage (includes CDN/static requests that Web Analytics misses): call \`create_observability_query\` with \`requestBody={ metric: 'vercel.request.count', aggregation: 'sum', startTime, endTime, scope: { type: 'project', ownerId: '${VERCEL_TEAM_ID}', projectIds: ['<project id>'] } }\` and \`teamId='${VERCEL_TEAM_ID}'\`. Use Nuxt project \`${VERCEL_PROJECT_ID}\`${VERCEL_NUXT_UI_PROJECT_ID ? ` or Nuxt UI project \`${VERCEL_NUXT_UI_PROJECT_ID}\`` : '; Nuxt UI metrics are unavailable until `NUXI_VERCEL_NUXT_UI_PROJECT_ID` is configured'}.
- MCP transport: filter \`request_path eq '/mcp' and environment eq 'production'\`. Raw content: \`endswith(request_path, '.md')\`. Negotiated Markdown: \`contains(http_accept, 'text/markdown')\`. Agent discovery/intake paths: \`/llms.txt\`, \`/llms-full.txt\`, \`/sitemap.md\`, \`/openapi.json\`, \`/mcp/server-card\`, \`/.well-known/ai-catalog.json\`, and \`/.well-known/mcp/server-card.json\` (now a redirect to the card). Useful groupings: \`client_user_agent\`, \`bot_category\`, \`bot_name\`, \`request_path\`, \`request_method\`, \`http_status\`, \`content_type\`.
- Without \`granularity\`, the timeseries uses sub-day buckets for multi-day windows (for example 1h or 4h over a week). For per-day figures pass \`granularity: { days: 1 }\` (\`{ hours: 1 }\` for hourly) and label rows with the bucket size the request used. Before reporting daily rows, check that they add up to roughly the ungrouped total.
- If a response says \`truncated: true\` or reports \`truncation.omittedArrayItems\`, only the returned timeseries was shortened. Do not call that a traffic/data gap; use the ungrouped \`summary\` for the complete total.
- Be precise: \`vercel.request.count\` counts HTTP requests, not logical MCP tool calls or unique agents. One MCP session performs initialization, discovery, tool calls, retries, and notifications. A \`.md\` path or \`curl/*\` user agent alone does not prove AI usage: humans can use “View as Markdown” / “Copy page”, and scripts use curl. Treat explicit \`Accept: text/markdown\`, known AI bot categories/names, and POST \`/mcp\` as stronger signals. Web Analytics is browser-oriented and must not be used to estimate curl, MCP, or raw Markdown traffic.
- Runtime: \`get_runtime_errors\` first, then \`get_runtime_logs\`; pass \`teamId='${VERCEL_TEAM_ID}'\` and \`projectId='${VERCEL_PROJECT_ID}'\` to both.
- Nuxi's Agent Runs live in the same project as the website (the \`eve\` service deploys alongside it): pass \`teamId='${VERCEL_TEAM_ID}'\` and \`projectId='${VERCEL_PROJECT_ID}'\` to \`list_agent_runs\` / \`get_agent_run\` (and \`teamId\` to \`list_agent_run_projects\`). A web chat's \`agentRunId\` (from \`admin-mcp__get-agent-chat\` / \`admin-mcp__list-agent-chats\`) is the \`runId\` for \`get_agent_run\`. Still NOT tokens/cost — use \`ai_gateway__*\`. Never fetch traces (\`get_agent_run_trace\` is not allowed).
- \`search_vercel_documentation\` needs no ids — general Vercel platform docs search.`
  : ''

export default defineMcpClientConnection({
  // Team-wide endpoint: Vercel no longer serves project-scoped URLs, so every call passes teamId/projectId (see instructions above).
  url: 'https://mcp.vercel.com',
  description: 'Vercel platform for nuxt.com: deployments, runtime logs/errors, web analytics, and Nuxi\'s own Agent Runs observability. Admin/Slack/schedule sessions only.',
  tools: { allow: ALLOWED_TOOLS },
  auth: adminOnlyVercelAuth('Vercel MCP', { connector: 'vercel/mcp', principalType: 'app', autoProvision: false })
})
