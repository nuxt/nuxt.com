import { z } from 'zod'

export interface SimilarIssue {
  title: string
  number: number
  repo: string
  url: string
  comments: number
}

const querySchema = z.object({
  title: z.string().trim().min(3).max(100),
  product: z.enum(AGENT_FEEDBACK_PRODUCTS)
})

/** Open GitHub issues that may already cover a draft, so the reviewer can react there instead of sending it. */
export default defineCachedEventHandler(async (event): Promise<{ issues: SimilarIssue[] }> => {
  const { title, product } = await getValidatedQuery(event, querySchema.parse)
  // Issue search matches every word, so a full title rarely finds anything: start with the distinctive words and
  // drop the last ones until something matches.
  const keywords = agentFeedbackKeywords(title).slice(0, 5)
  for (const size of [...new Set([keywords.length, 3, 2])].filter(size => size >= 2 && size <= keywords.length)) {
    const result = await searchGitHubIssues(event, { query: keywords.slice(0, size).join(' '), repo: AGENT_FEEDBACK_REPOS[product], state: 'open' })
    if ('error' in result) break
    // GitHub ranks loosely: keep issues whose own title shares at least two distinctive words with the report.
    const issues = result.issues.filter(issue => agentFeedbackKeywords(issue.title).filter(word => keywords.includes(word)).length >= 2)
    if (issues.length) {
      return { issues: issues.slice(0, 5).map(({ title, number, repo, url, comments }) => ({ title, number, repo, url, comments })) }
    }
  }
  return { issues: [] }
}, {
  maxAge: 60 * 60,
  // Titles that reduce to the same keywords share one search.
  getKey: (event) => {
    const { product, title } = getQuery(event)
    return `v2:${product}:${agentFeedbackKeywords(String(title ?? '')).slice(0, 5).join('-')}`
  }
})
