import { $fetch } from 'ofetch'

const NUXT_ORGS = ['nuxt', 'nuxt-modules', 'nuxt-content']
const REPO_RE = /^[a-z0-9-]+\/[\w.-]+$/i

/** Neutralize GitHub Search qualifiers (`org:`, `repo:`, `is:`, etc.), grouping, and uppercase boolean operators. */
export function sanitizeGitHubQuery(raw: string): string {
  return raw
    .replace(/[:()"\\]+/g, ' ')
    .replace(/(?:^|\s)[-+]+(?=\S)/g, ' ')
    .replace(/\b(?:AND|OR|NOT)\b/g, match => match.toLowerCase())
    .replace(/\s+/g, ' ')
    .trim()
}

interface GitHubSearchResult {
  total_count: number
  items: Array<{
    title: string
    number: number
    state: string
    html_url: string
    created_at: string
    body: string | null
    comments: number
    labels: Array<{ name: string }>
    repository_url: string
  }>
}

export async function searchGitHubIssues(
  input: { query: string, repo?: string, state?: 'open' | 'closed' | 'all', limit?: number }
) {
  const { query, repo, state = 'all', limit = 8 } = input
  const token = useRuntimeConfig().github.token

  const cleanedQuery = sanitizeGitHubQuery(query)
  if (!cleanedQuery) {
    return { total: 0, issues: [], message: 'No matching issues found.' }
  }

  let q = cleanedQuery
  if (repo) {
    if (!REPO_RE.test(repo) || repo.includes('..')) {
      return { error: 'Invalid repository format. Expected "owner/repo".' }
    }
    q += ` repo:${repo}`
  } else {
    // GitHub Search API rejects `(org:a OR org:b)` with 0 results; repeated `org:` qualifiers act as OR.
    q += ` ${NUXT_ORGS.map(org => `org:${org}`).join(' ')}`
  }
  if (state !== 'all') {
    q += ` state:${state}`
  }
  q += ' is:issue is:public'

  const perPage = Math.min(Math.max(limit, 1), 15)
  const url = `https://api.github.com/search/issues?q=${encodeURIComponent(q)}&per_page=${perPage}&sort=relevance`

  const headers: Record<string, string> = {
    'Accept': 'application/vnd.github.v3+json',
    'User-Agent': 'nuxt-agent'
  }
  if (token) {
    headers.Authorization = `token ${token}`
  }

  try {
    const data = await $fetch<GitHubSearchResult>(url, { headers, timeout: 5000 })

    const allowedPrefixes = repo
      ? [`https://api.github.com/repos/${repo.toLowerCase()}`]
      : NUXT_ORGS.map(org => `https://api.github.com/repos/${org}/`)

    const scopedItems = (data.items ?? []).filter((issue) => {
      const repoUrl = issue.repository_url?.toLowerCase() ?? ''
      return repo
        ? repoUrl === allowedPrefixes[0]
        : allowedPrefixes.some(prefix => repoUrl.startsWith(prefix))
    })

    if (!scopedItems.length) {
      return { total: 0, issues: [], message: 'No matching issues found.' }
    }

    // Prefer recent issues over multi-year-old threads while keeping GitHub's relevance order as the base.
    const now = Date.now()
    const ranked = scopedItems
      .map((issue, idx) => {
        const ageDays = Math.max(0, (now - Date.parse(issue.created_at)) / 86_400_000)
        const recency = ageDays <= 90 ? 4 : ageDays <= 365 ? 2 : ageDays <= 730 ? 0.5 : 0
        const openBonus = issue.state === 'open' ? 0.5 : 0
        return { issue, score: (scopedItems.length - idx) + recency + openBonus }
      })
      .sort((a, b) => b.score - a.score)
      .map(({ issue }) => ({
        title: issue.title,
        number: issue.number,
        repo: issue.repository_url.replace('https://api.github.com/repos/', ''),
        state: issue.state,
        labels: issue.labels.map(l => l.name),
        url: issue.html_url,
        date: issue.created_at.slice(0, 10),
        comments: issue.comments,
        body: issue.body
          ? issue.body.slice(0, 500) + (issue.body.length > 500 ? '…' : '')
          : null
      }))

    return {
      total: data.total_count,
      issues: ranked
    }
  } catch (error) {
    const err = error as Error & { statusCode?: number, status?: number }
    const status = err.statusCode ?? err.status
    if (status === 403 || status === 429) {
      return { error: 'GitHub Search API rate limit exceeded. Try again shortly.', rateLimited: true }
    }
    return { error: status ? `GitHub search failed (${status}).` : 'GitHub search failed.' }
  }
}
