import { defineCachedFunction } from 'nitropack/runtime'
import { hash } from 'ohash'
import type { H3Event } from 'h3'
import { z } from 'zod'
import { compare, isValid } from 'verkit'
import { CHANGELOG_REPOS, GITHUB_PAGE_SIZE, type RawRelease } from '../../../utils/changelog'

const MAX_TOTAL_CHARS = 16_000
const EXTENDED_HISTORY_CAP = 200

function oldestSemverRelease(releases: RawRelease[]): { ver: string, tag: string } | undefined {
  let oldest: { ver: string, tag: string } | undefined
  for (const r of releases) {
    const ver = parseSemver(r.tag)
    if (!ver) continue
    if (!oldest || compare(ver, oldest.ver) < 0) {
      oldest = { ver, tag: r.tag }
    }
  }
  return oldest
}

function isGitHubBadgeLine(trimmed: string): boolean {
  if (!/^\[?!\[/.test(trimmed)) return false
  for (const match of trimmed.matchAll(/\]\((https?:\/\/[^)\s]+)\)/g)) {
    try {
      const host = new URL(match[1]!).hostname
      if (host === 'github.com' || host.endsWith('.githubusercontent.com')) return true
    } catch {
      // ignore malformed URLs
    }
  }
  return false
}

function parseSemver(raw: string): string | undefined {
  const match = raw.trim().replace(/^v/i, '').match(/^(\d+\.\d+\.\d+(?:-[\w.-]+)?)/)
  return match ? match[1] : undefined
}

function parseSemverBound(raw: string): string | undefined {
  const cleaned = raw.trim().replace(/^v/i, '')
  return isValid(cleaned) ? cleaned : undefined
}

/** Extract highlights, breaking changes, and top-level section headings/bullets without noisy commit tables. */
function summarizeReleaseMarkdown(markdown: string, maxChars: number): string {
  if (!markdown) return ''
  const lines = markdown.split(/\r?\n/)
  const kept: string[] = []
  let inPrSection = false
  let chars = 0

  for (const line of lines) {
    const trimmed = line.trim()
    const isHeading = /^#{1,4}\s/.test(trimmed)
    if (isHeading && /\b(?:contributors|full changelog|chore|ci|internal|housekeeping)\b/i.test(trimmed)) {
      inPrSection = true
      continue
    }
    if (isHeading) {
      inPrSection = false
    }
    if (inPrSection) continue
    // Drop standalone contributor badges or raw compare links
    if (isGitHubBadgeLine(trimmed)) continue

    const nextLen = chars + line.length + 1
    if (nextLen > maxChars) {
      kept.push('', '[Release notes truncated. Open url for full notes.]')
      break
    }
    kept.push(line)
    chars = nextLen
  }

  return kept.join('\n').trim()
}

const inputSchema = z.object({
  repo: z.enum(CHANGELOG_REPOS).optional().describe('Repository filter (e.g. "nuxt/nuxt", "nuxt/ui"). Omit for all tracked repos.'),
  from: z.string().optional().describe('Exclusive lower semver bound (e.g. "4.5.2") to inspect releases after an installed version'),
  to: z.string().optional().describe('Inclusive upper semver bound (e.g. "4.7.1")'),
  limit: z.number().min(1).max(20).default(5).describe('Max releases to return (default: 5, max: 20)'),
  detail: z.enum(['summary', 'full']).optional().describe('summary (compact highlights/changes; default when >2 releases or range is used) or full')
})

const getResult = defineCachedFunction(async (_event: H3Event, { repo, from, to, limit, detail }: z.output<typeof inputSchema>) => {
  const fromVer = from ? parseSemverBound(from) : undefined
  if (from && !fromVer) {
    throw createError({ statusCode: 400, message: `Invalid "from" version "${from}": expected semver like "4.5.2"` })
  }
  const toVer = to ? parseSemverBound(to) : undefined
  if (to && !toVer) {
    throw createError({ statusCode: 400, message: `Invalid "to" version "${to}": expected semver like "4.7.1"` })
  }

  const releases = await fetchRawReleases() || []
  let scoped = repo
    ? releases.filter(r => r.repo === repo)
    : releases

  // When a single-repo version range extends past the default 30-release page, fetch deeper history (up to 200 releases).
  let pageCap = GITHUB_PAGE_SIZE
  const lowerBound = fromVer ?? toVer
  if (repo && lowerBound && scoped.length >= GITHUB_PAGE_SIZE && typeof fetchRepoReleases === 'function') {
    const oldest = oldestSemverRelease(scoped)
    if (!oldest || compare(lowerBound, oldest.ver) < 0) {
      const extended = await fetchRepoReleases(repo).catch(() => undefined)
      if (extended?.length) {
        scoped = extended
        pageCap = EXTENDED_HISTORY_CAP
      }
    }
  }

  let historyTruncatedNote: string | undefined
  if (lowerBound) {
    if (repo) {
      const oldest = oldestSemverRelease(scoped)
      if (scoped.length >= pageCap && oldest && compare(lowerBound, oldest.ver) < 0) {
        historyTruncatedNote = `Loaded history for "${repo}" only goes back to ${oldest.tag} (${scoped.length} releases); see https://github.com/${repo}/releases for older releases.`
      }
    } else {
      const perRepo = new Map<string, RawRelease[]>()
      for (const r of scoped) {
        const list = perRepo.get(r.repo)
        if (list) list.push(r)
        else perRepo.set(r.repo, [r])
      }
      const clipped = [...perRepo.entries()]
        .filter(([, list]) => {
          if (list.length < GITHUB_PAGE_SIZE) return false
          const oldest = oldestSemverRelease(list)
          return Boolean(oldest && compare(lowerBound, oldest.ver) < 0)
        })
        .map(([name]) => name)
      if (clipped.length) {
        historyTruncatedNote = `Only the newest ${GITHUB_PAGE_SIZE} releases per repo are loaded without a repo filter; pass repo explicitly for deeper history (${clipped.join(', ')}).`
      }
    }
  }

  let filtered = scoped
  if (fromVer || toVer) {
    filtered = scoped.filter((r) => {
      const tagVer = parseSemver(r.tag)
      if (!tagVer) return false
      if (fromVer && compare(tagVer, fromVer) <= 0) return false
      if (toVer && compare(tagVer, toVer) > 0) return false
      return true
    })
  }

  if (filtered.length === 0) {
    const extra = historyTruncatedNote ? ` ${historyTruncatedNote}` : ''
    throw createError({
      statusCode: 404,
      message: repo
        ? `No releases found for "${repo}"${from || to ? ` in range ${from ?? '*'}..${to ?? '*'}` : ''}.${extra}`
        : `No matching releases found.${extra}`
    })
  }

  const slice = filtered.slice(0, limit)
  const useSummary = detail ? detail === 'summary' : (slice.length > 2 || Boolean(from || to))
  const perReleaseBudget = Math.max(
    600,
    Math.min(useSummary ? 2_000 : 4_000, Math.floor(MAX_TOTAL_CHARS / slice.length))
  )

  return slice.map((r, idx) => {
    let md = useSummary
      ? summarizeReleaseMarkdown(r.markdown, perReleaseBudget)
      : (r.markdown && r.markdown.length > perReleaseBudget
          ? r.markdown.slice(0, perReleaseBudget) + '\n\n[Release notes truncated. Open url for full notes.]'
          : r.markdown)
    if (historyTruncatedNote && idx === slice.length - 1) {
      md = `${md}\n\n[${historyTruncatedNote}]`.trim()
    }
    return { title: r.title, repo: r.repo, tag: r.tag, date: r.date, url: r.url, markdown: md }
  })
}, {
  name: 'mcp-get-changelog',
  maxAge: 3600,
  swr: false,
  getKey: (event, args) => hash([getRequestURL(event).origin, args])
})

export default defineMcpTool({
  description: `Retrieves releases and upgrade deltas for Nuxt core and official modules. Pass from/to (e.g. from: "4.5.2", to: "4.7.1") to review breaking changes and highlights across a dependency bump without dumping full commit logs.`,
  inputSchema: inputSchema.meta({ examples: [
    { repo: 'nuxt/nuxt', from: '4.5.2', to: '4.7.1' },
    { repo: 'nuxt/ui', limit: 3 },
    { limit: 5 }
  ] }),
  annotations: {
    readOnlyHint: true,
    openWorldHint: true
  },
  handler: args => getResult(useEvent(), args)
})
