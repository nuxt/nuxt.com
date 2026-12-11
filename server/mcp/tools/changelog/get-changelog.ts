import { defineCachedFunction } from 'nitropack/runtime'
import { hash } from 'ohash'
import type { H3Event } from 'h3'
import { z } from 'zod'
import { CHANGELOG_REPOS } from '../../../utils/changelog'

const inputSchema = z.object({
  repo: z.enum(CHANGELOG_REPOS).optional().describe('Filter by repository (e.g., "nuxt/ui", "nuxt/nuxt"). If omitted, returns releases from all tracked repos.'),
  limit: z.number().min(1).max(20).default(5).describe('Number of releases to return (default: 5, max: 20)')
})

const getResult = defineCachedFunction(async (event: H3Event, { repo, limit }: z.output<typeof inputSchema>) => {
  const releases = await fetchRawReleases() || []

  const filtered = repo
    ? releases.filter(r => r.repo === repo)
    : releases

  if (filtered.length === 0) {
    throw createError({ statusCode: 404, message: repo ? `No releases found for repository "${repo}"` : 'No releases found' })
  }

  return filtered.slice(0, limit).map((r) => {
    const md = r.markdown && r.markdown.length > 4_000
      ? r.markdown.slice(0, 4_000) + '\n\n[Release notes truncated. Visit the full release page for details.]'
      : r.markdown
    return { title: r.title, repo: r.repo, tag: r.tag, date: r.date, url: r.url, markdown: md }
  })
}, {
  name: 'mcp-get-changelog',
  maxAge: 3600,
  swr: false,
  getKey: (event, args) => hash([getRequestURL(event).origin, args])
})

export default defineMcpTool({
  description: `Retrieves the latest releases from Nuxt core and official modules (changelog).

WHEN TO USE: Use this tool when users ask about:
- "What's new in Nuxt?" - latest releases and changes
- "What changed in Nuxt UI?" - specific module updates
- "Show me recent bug fixes" - browse recent changelogs
- "What version of nuxt/content was just released?" - check latest versions
- "Changelog for Nuxt" - general changelog queries

OUTPUT: Returns releases with title, repo, tag, date, and raw markdown body. Optionally filter by one of the tracked repositories.`,
  inputSchema: inputSchema.meta({ examples: [
    { limit: 5 },
    { repo: 'nuxt/ui', limit: 3 }
  ] }),
  annotations: {
    readOnlyHint: true,
    openWorldHint: true
  },
  handler: args => getResult(useEvent(), args)
})
