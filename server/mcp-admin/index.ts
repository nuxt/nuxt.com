import { defineMcpServer } from '@nuxtjs/mcp-toolkit/server'
import { accounts } from '@nuxtjs/mcp-toolkit/oauth/accounts'
import { posthog } from '@nuxtjs/mcp-toolkit/posthog'
import { CURRENT_DOCS_VERSION } from '../../shared/utils/docs'
import { MCP_OAUTH_READ_ONLY_SCOPES } from '../../shared/utils/mcp-admin'

/** `sub` of the Nuxi agent's service token; never a user ID, which `isMcpAdmin` looks up. */
const NUXI_SERVICE_SUB = 'service:nuxi'

export default defineMcpServer({
  name: 'admin',
  websiteUrl: `https://nuxt.com/docs/${CURRENT_DOCS_VERSION}/guide/ai/mcp`,
  description: 'Authenticated MCP handler for the Nuxt team to query feedback, agent chats, votes and template checks from the production database, Google Search Console data and field Core Web Vitals for nuxt.com.',
  icons: [
    { src: 'https://nuxt.com/icon.png', mimeType: 'image/png', sizes: ['64x64'] }
  ],
  instructions: `You are connected to the Nuxt admin MCP. You can query docs feedback, saved web chat sessions, and per-message votes from the production database, Google Search Console data, and field Core Web Vitals (Chrome UX Report) for nuxt.com.

Tools:
- Feedback: \`feedback-stats\`, \`list-feedback\`
- Agent quality: \`agent-usage-stats\` (web chats + votes only), \`list-agent-chats\`, \`get-agent-chat\`, \`list-agent-votes\`
- Google Search: \`search-console-analytics\` (clicks, impressions, CTR, position), \`search-console-inspect-url\` (indexing of one URL), \`search-console-sitemaps\`
- Live pages: \`page-head\` (redirects, status, title, meta description, canonical and robots of one page on nuxt.com or a subdomain)
- Performance: \`crux-web-vitals\` (field LCP, INP, CLS from real Chrome users, per page or site, with weekly trend)
- Templates: \`template-check-status\` (which templates pass the daily check, and why they fail), \`start-template-checks\` (re-check some of them on Vercel Sandbox: pass \`slugs\` or \`failing\`, each one runs a sandbox for up to 15 minutes)

**Usage, tokens, cost, duration, and Slack runs** are in Vercel Observability → Agent Runs (nuxt project). Never report token/cost numbers from local DB — they are stale or absent post-Eve.

For recurring tasks, prefer the prompts (\`summarize-feedback\`, \`triage-problematic-pages\`, \`review-agent-chats\`, \`weekly-digest\`, \`seo-opportunities\`) which already chain the right tool calls.

Default to recent data (last 7-30 days) unless the user asks for a longer window. Always include direct links (path / chat id) so the team can drill down on the website.`,
  // The endpoint issues its own tokens for the site's GitHub sign-in: MCP clients are approved on
  // `/oauth/authorize`. Nothing is stored; everything it issues is sealed with a key derived from `NUXT_APP_SECRET`.
  oauth: accounts({
    login: '/login',
    consent: '/oauth/authorize',
    user: async (event) => {
      const { user } = await getUserSession(event)
      return user && { sub: user.id, name: user.name, username: user.username, avatar: user.avatar }
    },
    // The Nuxi agent has no GitHub account to sign in with, and runs scheduled jobs with nobody behind them.
    // Kept strictly read-only (`admin:templates:write` is excluded so the service token cannot queue sandboxes).
    serviceTokens: [{
      token: () => useRuntimeConfig().mcpAdminToken,
      claims: { sub: NUXI_SERVICE_SUB, scope: MCP_OAUTH_READ_ONLY_SCOPES.join(' ') }
    }]
  }),
  // Refuses non-admins before the consent page, and on every call: an admin can leave the team after approving a client.
  authorize: ({ sub }) => sub === NUXI_SERVICE_SUB || isMcpAdmin(sub),
  // Agents may say why they call a tool and which model they run as; PostHog shows both under MCP analytics.
  intent: true,
  model: true,
  observers: [posthog(mcpPostHogClient, {
    flush: true,
    serverBuild: process.env.VERCEL_GIT_COMMIT_SHA,
    // Marks team members as internal so project filters drop their events; the service token stays anonymous.
    identify: (event) => {
      const sub = event.context.oauth?.sub
      if (!sub || sub === NUXI_SERVICE_SUB || sub.includes('@')) return undefined
      return { distinctId: sub, properties: { $internal_or_test_user: true } }
    }
  })]
})
