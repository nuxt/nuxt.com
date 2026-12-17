import { defineCachedFunction } from 'nitropack/runtime'
import { hash } from 'ohash'
import type { H3Event } from 'h3'
import { z } from 'zod'
import { getAgentDocument } from '#agent-discovery'
import { docsInstanceKey } from '#shared/utils/content'
import { docsPathPrefix } from '#shared/utils/docs'
import { searchGitHubIssues } from '../../../../layers/nuxi/server/utils/search-github-issues'

const NOSTICS_RE = /\b(?:NUXT_)?([EB]\d{1,4})\b/i

const inputSchema = z.object({
  query: z.string().min(2).max(300).describe('Nostics error code (e.g. "NUXT_E1001", "NUXT_B4025") or error/warning text (e.g. "INVALID_EXTERNAL_ID unctx", "css.devSourcemap")'),
  version: z.enum(['4.x', '5.x']).optional().default('4.x').describe('Nuxt docs version for Nostics error pages (default: 4.x)'),
  includeIssues: z.boolean().optional().default(true).describe('Also search live GitHub issues across nuxt, nuxt-modules, and nuxt-content (default: true)')
})

const getResult = defineCachedFunction(async (event: H3Event, { query, version = '4.x', includeIssues = true }: z.output<typeof inputSchema>) => {
  const codeMatch = query.match(NOSTICS_RE)
  const normalizedCode = codeMatch ? codeMatch[1]!.toLowerCase() : undefined
  const errorsDir = `${docsPathPrefix(version)}/errors`

  let exactDoc: { code: string, path: string, url: string, markdown: string } | undefined
  let relatedErrorDocs: Array<{ code: string, path: string, description: string }> = []

  if (normalizedCode) {
    const docPath = `${errorsDir}/${normalizedCode}`
    const doc = await getAgentDocument(event, docPath, { includeExcluded: true }).catch(() => null)
    if (doc && !('redirect' in doc)) {
      const md = doc.markdown.length > 4_000
        ? doc.markdown.slice(0, 4_000) + '\n\n[Error doc truncated.]'
        : doc.markdown
      exactDoc = {
        code: `NUXT_${normalizedCode.toUpperCase()}`,
        path: docPath,
        url: `https://nuxt.com${docPath}`,
        markdown: md
      }
    }
  }

  if (!exactDoc && typeof listInstancePages === 'function') {
    const errorPages = await listInstancePages(docsInstanceKey(version), { dir: errorsDir }).catch(() => [])
    const terms = query.toLowerCase().split(/[^a-z0-9_]+/).filter(t => t.length >= 2 && t !== 'nuxt')
    relatedErrorDocs = errorPages
      .map((page) => {
        const hay = `${page.title} ${page.path} ${page.description}`.toLowerCase()
        let hits = 0
        for (const t of terms) {
          if (hay.includes(t)) hits++
        }
        return { page, hits }
      })
      .filter(entry => entry.hits > 0)
      .sort((a, b) => b.hits - a.hits)
      .slice(0, 5)
      .map(({ page }) => ({
        code: page.title,
        path: page.path,
        description: page.description
      }))
  }

  let githubIssues: {
    total?: number
    issues?: Array<{ title: string, number: number, repo: string, state: string, date: string, url: string, excerpt?: string }>
    error?: string
    rateLimited?: boolean
  } | undefined

  if (includeIssues) {
    const res = await searchGitHubIssues({ query, limit: 5 })
    if ('error' in res && res.error) {
      githubIssues = { error: res.error, ...('rateLimited' in res && res.rateLimited ? { rateLimited: true } : {}) }
    } else if ('issues' in res && res.issues) {
      githubIssues = {
        total: res.total,
        issues: res.issues.map(issue => ({
          title: issue.title,
          number: issue.number,
          repo: issue.repo,
          state: issue.state,
          date: issue.date,
          url: issue.url,
          ...(issue.body ? { excerpt: issue.body.slice(0, 220) } : {})
        }))
      }
    }
  }

  let hint: string | undefined
  if (!exactDoc && !relatedErrorDocs.length) {
    if (!includeIssues) {
      hint = 'No matching Nostics error doc found. Try shorter keywords, pass includeIssues: true, or call search-documentation.'
    } else if (githubIssues?.error) {
      hint = 'No matching Nostics error doc found, and live GitHub issue search failed (see githubIssues.error). Try search-documentation or retry later.'
    } else if (!githubIssues?.issues?.length) {
      hint = 'No matching Nostics error doc or GitHub issue found. Try shorter keywords or call search-documentation.'
    }
  }

  return {
    query,
    version,
    ...(exactDoc ? { errorDoc: exactDoc } : {}),
    ...(relatedErrorDocs.length ? { relatedErrorDocs } : {}),
    ...(githubIssues ? { githubIssues } : {}),
    ...(hint ? { hint } : {})
  }
}, {
  name: 'mcp-diagnose-nuxt-error',
  maxAge: 600,
  swr: false,
  validate: entry => !entry.value?.githubIssues?.error,
  getKey: (event, args) => hash([getRequestURL(event).origin, args])
})

export default defineMcpTool({
  public: true,
  description: `Diagnoses a Nuxt error code (Nostics NUXT_E*/NUXT_B*) or build/runtime error message by looking up official /docs/<version>/errors/* pages and searching recent GitHub issues across nuxt, nuxt-modules, and nuxt-content.`,
  inputSchema: inputSchema.meta({ examples: [
    { query: 'NUXT_E1001' },
    { query: 'INVALID_EXTERNAL_ID unctx' },
    { query: 'NUXT_B4025', includeIssues: false }
  ] }),
  annotations: {
    readOnlyHint: true,
    openWorldHint: true
  },
  handler: args => getResult(useEvent(), args)
})
