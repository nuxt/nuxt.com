const NUXT_ORGS = ['nuxt', 'nuxt-modules', 'nuxt-content']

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

  let q = query.trim()
  if (repo) {
    q += ` repo:${repo}`
  } else {
    // GitHub Search API rejects `(org:a OR org:b)` with 0 results; repeated `org:` qualifiers act as OR.
    q += ` ${NUXT_ORGS.map(org => `org:${org}`).join(' ')}`
  }
  if (state !== 'all') {
    q += ` state:${state}`
  }
  q += ' is:issue'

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

    if (!data.items?.length) {
      return { total: 0, issues: [], message: 'No matching issues found.' }
    }

    // Prefer recent issues over multi-year-old threads while keeping GitHub's relevance order as the base.
    const now = Date.now()
    const ranked = data.items
      .map((issue, idx) => {
        const ageDays = Math.max(0, (now - Date.parse(issue.created_at)) / 86_400_000)
        const recency = ageDays <= 90 ? 4 : ageDays <= 365 ? 2 : ageDays <= 730 ? 0.5 : 0
        const openBonus = issue.state === 'open' ? 0.5 : 0
        return { issue, score: (data.items.length - idx) + recency + openBonus }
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
    return { error: `GitHub search failed: ${err.message}` }
  }
}
