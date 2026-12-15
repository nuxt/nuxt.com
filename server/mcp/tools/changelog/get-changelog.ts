import { defineCachedFunction } from 'nitropack/runtime'
import { hash } from 'ohash'
import type { H3Event } from 'h3'
import { z } from 'zod'
import { compare, isValid } from 'verkit'
import { CHANGELOG_REPOS } from '../../../utils/changelog'

const MAX_TOTAL_CHARS = 16_000

function parseTagSemver(raw: string): string | undefined {
  const match = raw.trim().replace(/^v/i, '').match(/^(\d+\.\d+\.\d+(?:-[\w.-]+)?)/)
  return match ? match[1] : undefined
}

function parseSemverBound(raw: string): string | undefined {
  const cleaned = raw.trim().replace(/^v/i, '')
  return isValid(cleaned) ? cleaned : undefined
}

const inputSchema = z.object({
  repo: z.enum(CHANGELOG_REPOS).optional().describe('Repository filter (e.g. "nuxt/nuxt", "nuxt/ui"). Omit for all tracked repos.'),
  from: z.string().optional().describe('Exclusive lower semver bound (e.g. "4.5.2") to inspect releases after an installed version'),
  to: z.string().optional().describe('Inclusive upper semver bound (e.g. "4.7.1")'),
  limit: z.number().min(1).max(20).default(5).describe('Max releases to return (default: 5, max: 20)')
})

const getResult = defineCachedFunction(async (_event: H3Event, { repo, from, to, limit }: z.output<typeof inputSchema>) => {
  const fromVer = from ? parseSemverBound(from) : undefined
  if (from && !fromVer) {
    throw createError({ statusCode: 400, message: `Invalid "from" version "${from}": expected semver like "4.5.2"` })
  }
  const toVer = to ? parseSemverBound(to) : undefined
  if (to && !toVer) {
    throw createError({ statusCode: 400, message: `Invalid "to" version "${to}": expected semver like "4.7.1"` })
  }

  const releases = await fetchRawReleases() || []
  let filtered = repo ? releases.filter(r => r.repo === repo) : releases

  if (fromVer || toVer) {
    filtered = filtered.filter((r) => {
      const tagVer = parseTagSemver(r.tag)
      if (!tagVer) return false
      if (fromVer && compare(tagVer, fromVer) <= 0) return false
      if (toVer && compare(tagVer, toVer) > 0) return false
      return true
    })
  }

  if (filtered.length === 0) {
    const rangeNote = from || to ? ` in range ${from ?? '*'}..${to ?? '*'} (only the latest 30 releases per repo are indexed)` : ''
    throw createError({
      statusCode: 404,
      message: repo ? `No releases found for "${repo}"${rangeNote}` : `No matching releases found${rangeNote}`
    })
  }

  const slice = filtered.slice(0, limit)
  const perReleaseBudget = Math.max(800, Math.min(4_000, Math.floor(MAX_TOTAL_CHARS / slice.length)))

  return slice.map((r) => {
    const markdown = r.markdown && r.markdown.length > perReleaseBudget
      ? r.markdown.slice(0, perReleaseBudget) + '\n\n[Release notes truncated. Open url for full notes.]'
      : r.markdown
    return { title: r.title, repo: r.repo, tag: r.tag, date: r.date, url: r.url, markdown }
  })
}, {
  name: 'mcp-get-changelog',
  maxAge: 1800,
  swr: false,
  getKey: (event, args) => hash([getRequestURL(event).origin, args])
})

export default defineMcpTool({
  description: `Retrieves recent releases and upgrade deltas for Nuxt core and official modules (latest 30 per repo). Pass from/to (e.g. from: "4.5.2", to: "4.7.1") to inspect changes across a dependency bump.`,
  inputSchema: inputSchema.meta({ examples: [
    { repo: 'nuxt/nuxt', from: '4.5.2', to: '4.7.1' },
    { repo: 'nuxt/ui', limit: 3 },
    { limit: 5 }
  ] }),
  annotations: {
    readOnlyHint: true,
    openWorldHint: false
  },
  handler: args => getResult(useEvent(), args)
})
