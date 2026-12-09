import { z } from 'zod'

export default defineMcpTool({
  description: `Lists reports that coding agents drafted and users reviewed and sent from nuxt.com/agent-feedback, grouped by problem, most reported first.

WHEN TO USE: To triage agent feedback about Nuxt, the CLI, Nitro, modules, docs, the MCP server or Nuxi: find what agents trip over most, then read a group's latest report in full with \`includeReport\`. Triage a group with \`triage-agent-feedback\` and its \`signature\`.

OUTPUT: One row per group (signature) with the report count, the latest title, product, reason, Nuxt versions seen, reporting agents and models, and first and last dates. With \`includeReport\`, also the latest full report and a GitHub issue drafted from it.`,
  inputSchema: {
    product: z.enum(AGENT_FEEDBACK_PRODUCTS).optional().describe('Restrict to one product.'),
    status: z.enum(AGENT_FEEDBACK_STATUSES).optional().default('new').describe('Triage status (default new).'),
    sinceDays: z.number().int().min(1).max(365).default(30).describe('Window in days (default 30).'),
    includeReport: z.boolean().default(false).describe('Include the latest full report of each group and an issue draft.'),
    limit: z.number().int().min(1).max(100).default(25)
  },
  annotations: {
    readOnlyHint: true,
    openWorldHint: false
  },
  inputExamples: [
    { sinceDays: 7 },
    { product: 'docs', includeReport: true, limit: 10 }
  ],
  enabled: event => isMcpAdmin(event),
  async handler({ product, status = 'new', sinceDays, includeReport, limit }) {
    const groups = await listAgentFeedbackGroups({ product, status, sinceDays, limit })
    return {
      groups: groups.map(({ report, ...group }) => ({
        ...group,
        triggerReason: report.triggerReason,
        ...includeReport && { report, issueDraft: agentFeedbackIssueDraft(report, group.reports) }
      }))
    }
  }
})
