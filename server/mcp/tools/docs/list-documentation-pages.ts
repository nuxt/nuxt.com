import { defineCachedFunction } from 'nitro/cache'
import { hash } from 'ohash'
import type { H3Event } from 'nitro/h3'
import { z } from 'zod'
import { getAgentSiteUrl } from '#agent-discovery'
import { cliInstanceKey, docsInstanceKey } from '#shared/utils/content'
import type { CliDocVersion } from '#shared/utils/cli'
import { AGENT_DOC_VERSIONS } from '#shared/utils/docs'

const STOP_WORDS = new Set([
  'a', 'an', 'and', 'for', 'from', 'how', 'in', 'is', 'nuxt', 'of', 'on', 'or', 'the', 'to', 'with'
])

const inputSchema = z.object({
  version: z.enum(['3.x', '4.x', '5.x', 'all']).optional().default('4.x').describe('Documentation version to list'),
  search: z.string().optional().describe('Keywords to filter title, path, and description. Recommended to avoid large results.'),
  limit: z.number().int().min(1).max(200).optional().describe('Max pages to return (defaults to 50 when searching, 200 otherwise)')
})

const getResult = defineCachedFunction(async (event: H3Event, { version, search, limit }: z.output<typeof inputSchema>) => {
  let allDocs: { title: string, path: string, description: string }[] = []

  const versions: CliDocVersion[] = version === 'all' ? [...AGENT_DOC_VERSIONS] : [version as CliDocVersion]

  for (const docsVersion of versions) {
    const docs = await listInstancePages(docsInstanceKey(docsVersion))
    if (!docs.length) {
      if (version === 'all') continue
      throw createError({ statusCode: 404, message: 'Documentation pages collection not found' })
    }
    allDocs.push(...docs)
    allDocs.push(...await listInstancePages(cliInstanceKey(docsVersion)).catch(() => []))
  }

  allDocs.push(...await listInstancePages('examples').catch(() => []))

  if (search) {
    const rawTerms = search.toLowerCase().split(/[\s/]+/).filter(Boolean)
    const terms = rawTerms.filter(t => t.length > 1 && !STOP_WORDS.has(t))
    const active = terms.length ? terms : rawTerms

    if (active.length) {
      const scored = allDocs
        .map((doc) => {
          const title = (doc.title ?? '').toLowerCase()
          const path = (doc.path ?? '').toLowerCase()
          const description = (doc.description ?? '').toLowerCase()
          let hits = 0
          let score = 0
          for (const t of active) {
            const inTitle = title.includes(t)
            const inPath = path.includes(t)
            const inDesc = description.includes(t)
            if (inTitle || inPath || inDesc) {
              hits++
              if (inTitle) score += 4
              if (inPath) score += 3
              if (inDesc) score += 1
            }
          }
          return { doc, hits, score }
        })
        .filter(entry => entry.hits > 0)

      const exact = scored.filter(entry => entry.hits === active.length)
      // Fall back to best partial matches instead of returning [] on multi-word queries
      const ranked = (exact.length ? exact : scored).sort((a, b) => b.hits - a.hits || b.score - a.score)
      allDocs = ranked.map(entry => entry.doc)
    }
  }

  const cap = limit ?? (search ? 50 : 200)
  return allDocs.slice(0, cap).map(doc => ({
    title: doc.title,
    path: doc.path,
    ...(search ? { description: doc.description } : {}),
    url: `${getAgentSiteUrl(event)}${doc.path}`
  }))
}, {
  name: 'mcp-list-documentation-pages',
  maxAge: 3600,
  swr: false,
  getKey: (event, args) => hash([getRequestURL(event).origin, args])
})

export default defineMcpTool({
  public: true,
  description: `Lists Nuxt docs page titles and paths for a version (3.x, 4.x, 5.x, or all), optionally filtered by keywords. Prefer search-documentation for topic questions and get-documentation-page for known paths.`,
  inputSchema: inputSchema.meta({ examples: [
    { search: 'data fetching', version: '4.x' },
    { search: 'middleware' },
    { version: '5.x', search: 'upgrade' }
  ] }),
  annotations: {
    readOnlyHint: true,
    openWorldHint: false
  },
  handler: args => getResult(useEvent(), args)
})
