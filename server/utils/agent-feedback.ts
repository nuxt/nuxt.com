import { z } from 'zod'
import { and, count, desc, eq, gte, max, min, ne, type SQL } from 'drizzle-orm'

export const agentFeedbackGroupsQuerySchema = z.object({
  status: z.enum(AGENT_FEEDBACK_STATUSES).default('new'),
  product: z.enum(AGENT_FEEDBACK_PRODUCTS).optional(),
  sinceDays: z.coerce.number().int().min(1).max(365).default(30),
  limit: z.coerce.number().int().min(1).max(100).default(25)
})

export const agentFeedbackTriageSchema = z.object({
  signature: z.string().min(1).max(500),
  status: z.enum(AGENT_FEEDBACK_STATUSES),
  issueUrl: z.string().url().regex(/^https:\/\/github\.com\/[\w.-]+\/[\w.-]+\/(?:issues|pull|discussions)\/\d+$/, 'Use a GitHub issue, pull request or discussion URL.').optional()
}).refine(input => input.issueUrl || (input.status !== 'issue' && input.status !== 'duplicate'), {
  message: 'Set `issueUrl` to the GitHub issue when the status is `issue` or `duplicate`.',
  path: ['issueUrl']
})

export interface AgentFeedbackGroup {
  signature: string
  reports: number
  status: typeof AGENT_FEEDBACK_STATUSES[number]
  issueUrl: string | null
  firstAt: Date
  lastAt: Date
  title: string
  product: string
  outcomes: string[]
  nuxtVersions: string[]
  agents: string[]
  /** The most recent report of the group. */
  report: AgentFeedbackReport
}

/** Reports grouped by problem (signature), most reported first. Shared by the admin page and the admin MCP. */
export async function listAgentFeedbackGroups(query: z.output<typeof agentFeedbackGroupsQuerySchema>): Promise<AgentFeedbackGroup[]> {
  const filters: SQL[] = [
    eq(schema.agentFeedback.status, query.status),
    gte(schema.agentFeedback.createdAt, new Date(Date.now() - query.sinceDays * 24 * 60 * 60 * 1000))
  ]
  if (query.product) filters.push(eq(schema.agentFeedback.product, query.product))

  const groups = await db
    .select({
      signature: schema.agentFeedback.signature,
      reports: count(),
      issueUrl: max(schema.agentFeedback.issueUrl),
      firstAt: min(schema.agentFeedback.createdAt),
      lastAt: max(schema.agentFeedback.createdAt)
    })
    .from(schema.agentFeedback)
    .where(and(...filters))
    .groupBy(schema.agentFeedback.signature)
    .orderBy(desc(count()), desc(max(schema.agentFeedback.createdAt)))
    .limit(query.limit)

  return Promise.all(groups.map(async (group) => {
    const rows = await db
      .select({ nuxtVersion: schema.agentFeedback.nuxtVersion, agent: schema.agentFeedback.agent, model: schema.agentFeedback.model, report: schema.agentFeedback.report })
      .from(schema.agentFeedback)
      .where(and(eq(schema.agentFeedback.signature, group.signature), ...filters))
      .orderBy(desc(schema.agentFeedback.id))
    const report = rows[0]!.report
    return {
      ...group,
      status: query.status,
      firstAt: group.firstAt!,
      lastAt: group.lastAt!,
      title: report.title,
      product: report.module ? `module:${report.module}` : report.product,
      outcomes: [...new Set(rows.map(row => row.report.outcome))],
      nuxtVersions: [...new Set(rows.map(row => row.nuxtVersion).filter((version): version is string => !!version))],
      agents: [...new Set(rows.map(row => `${row.agent} (${row.model})`))],
      report
    }
  }))
}

/** Sets the triage status of every report in a group. Returns how many reports changed. */
export async function triageAgentFeedbackGroup({ signature, status, issueUrl }: z.output<typeof agentFeedbackTriageSchema>): Promise<number> {
  const updated = await db
    .update(schema.agentFeedback)
    .set({ status, issueUrl: status === 'issue' || status === 'duplicate' ? issueUrl : null })
    .where(eq(schema.agentFeedback.signature, signature))
    .returning({ id: schema.agentFeedback.id })
  return updated.length
}

/**
 * The triage state a new report joins: once a group is triaged, later reports of the same problem follow it, so a
 * dismissed problem stays dismissed and an issue keeps counting reports, instead of reappearing as new.
 */
export async function inheritedAgentFeedbackStatus(signature: string): Promise<{ status: typeof AGENT_FEEDBACK_STATUSES[number], issueUrl: string | null }> {
  const [triaged] = await db
    .select({ status: schema.agentFeedback.status, issueUrl: schema.agentFeedback.issueUrl })
    .from(schema.agentFeedback)
    .where(and(eq(schema.agentFeedback.signature, signature), ne(schema.agentFeedback.status, 'new')))
    .orderBy(desc(schema.agentFeedback.id))
    .limit(1)
  return triaged ?? { status: 'new', issueUrl: null }
}
