import type { McpEventsStorage } from '@nuxtjs/mcp-toolkit/server'
import { z } from 'zod'
import { CHANGELOG_PRODUCTS, CHANGELOG_REPOS, type ChangelogRepo } from './changelog'

const SITE_ORIGIN = 'https://nuxt.com'
const MAX_RELEASE_BODY_LENGTH = 16_000
const UPSTASH_NAMESPACE = 'mcp-events:'

export function createUpstashEventLogStorage(
  url: string,
  token: string,
  send: typeof fetch = globalThis.fetch
): McpEventsStorage {
  const endpoint = url.replace(/\/+$/, '')

  async function command(args: string[]): Promise<unknown> {
    const response = await send(endpoint, {
      method: 'POST',
      headers: {
        'authorization': `Bearer ${token}`,
        'content-type': 'application/json'
      },
      body: JSON.stringify(args)
    })
    if (!response.ok) {
      throw new Error(`Upstash REST request failed (${response.status}).`)
    }
    const body = await response.json() as { result?: unknown, error?: string }
    if (body.error) {
      throw new Error(`Upstash REST error: ${body.error}`)
    }
    return body.result
  }

  return {
    async getItem(key: string): Promise<unknown> {
      const raw = await command(['GET', `${UPSTASH_NAMESPACE}${key}`])
      return typeof raw === 'string' ? JSON.parse(raw) : null
    },
    async setItem(key: string, value: unknown): Promise<void> {
      await command(['SET', `${UPSTASH_NAMESPACE}${key}`, JSON.stringify(value ?? null)])
    },
    async removeItem(key: string): Promise<void> {
      await command(['UNLINK', `${UPSTASH_NAMESPACE}${key}`])
    },
    async getKeys(): Promise<string[]> {
      return []
    }
  }
}

function createMemoryEventLogStorage(): McpEventsStorage {
  const store = new Map<string, unknown>()
  return {
    async getItem(key: string): Promise<unknown> {
      return store.has(key) ? store.get(key) : null
    },
    async setItem(key: string, value: unknown): Promise<void> {
      store.set(key, value)
    },
    async removeItem(key: string): Promise<void> {
      store.delete(key)
    },
    async getKeys(base: string): Promise<string[]> {
      return [...store.keys()].filter(key => key.startsWith(base))
    }
  }
}

/**
 * Resolves Upstash REST storage lazily from the same env vars as
 * `eventsOptions.webhook.storage: 'upstash'`, falling back to in-memory
 * storage in local dev and tests when Upstash credentials are absent.
 */
export function createMcpEventLogStorage(): McpEventsStorage {
  let resolved: McpEventsStorage | undefined

  function resolve(): McpEventsStorage {
    if (resolved) return resolved
    const url = (process.env.UPSTASH_REDIS_REST_URL || process.env.KV_REST_API_URL)?.trim()
    const token = (process.env.UPSTASH_REDIS_REST_TOKEN || process.env.KV_REST_API_TOKEN)?.trim()
    resolved = url && token ? createUpstashEventLogStorage(url, token) : createMemoryEventLogStorage()
    return resolved
  }

  return {
    getItem: (key: string) => resolve().getItem(key),
    setItem: (key: string, value: unknown) => resolve().setItem(key, value),
    removeItem: (key: string) => resolve().removeItem(key),
    getKeys: (base: string) => resolve().getKeys(base)
  }
}

export const RELEASE_KINDS = ['major', 'minor', 'patch'] as const
export type ReleaseKind = (typeof RELEASE_KINDS)[number]

export const releasePublishedInputSchema = z.object({
  repos: z.array(z.enum(CHANGELOG_REPOS)).min(1).optional()
    .describe('Only notify for releases from these repositories (e.g. ["nuxt/nuxt", "nuxt/ui"]). Omit for all tracked repos.'),
  kinds: z.array(z.enum(RELEASE_KINDS)).min(1).optional()
    .describe('Filter by release semver kind: "major", "minor", or "patch".'),
  minMajor: z.number().int().positive().optional()
    .describe('Minimum major version number to match (e.g. 5 to watch specifically for Nuxt 5+).')
}).strict().meta({
  examples: [
    { repos: ['nuxt/nuxt'], kinds: ['major'], minMajor: 5 },
    { repos: ['nuxt/nuxt', 'nuxt/ui'], kinds: ['major', 'minor'] }
  ]
})

export const releasePublishedPayloadSchema = z.object({
  repo: z.enum(CHANGELOG_REPOS),
  product: z.string(),
  tag: z.string(),
  version: z.string(),
  kind: z.enum(RELEASE_KINDS),
  title: z.string(),
  publishedAt: z.string(),
  url: z.string().url(),
  upgradeGuideUrl: z.string().url(),
  changelogUrl: z.string().url(),
  body: z.string()
})

export const blogPublishedInputSchema = z.object({
  categories: z.array(z.string().min(1)).min(1).optional()
    .describe('Filter by blog category (e.g. ["Release"], ["Article"]). Case-insensitive.'),
  tags: z.array(z.string().min(1)).min(1).optional()
    .describe('Filter by tag or keyword appearing in tags, title, or description (case-insensitive).')
}).strict().meta({
  examples: [
    { categories: ['Release'] },
    { tags: ['nitro', 'performance'] }
  ]
})

export const blogPublishedPayloadSchema = z.object({
  slug: z.string(),
  path: z.string(),
  title: z.string(),
  description: z.string(),
  category: z.string(),
  tags: z.array(z.string()),
  publishedAt: z.string(),
  url: z.string().url(),
  rawUrl: z.string().url()
})

export type ReleasePublishedFilter = z.infer<typeof releasePublishedInputSchema>
export type ReleasePublishedPayload = z.infer<typeof releasePublishedPayloadSchema>
export type BlogPublishedFilter = z.infer<typeof blogPublishedInputSchema>
export type BlogPublishedPayload = z.infer<typeof blogPublishedPayloadSchema>

export interface GitHubReleaseEventSource {
  repo: ChangelogRepo
  tag: string
  title?: string | null
  publishedAt: string
  url: string
  body?: string | null
}

export interface BlogPostEventSource {
  path: string
  title: string
  description: string
  date: string
  category?: string
  tags?: string[]
}

export function parseSemverInfo(tagOrVersion: string): { major: number, version: string, kind: ReleaseKind } | null {
  const match = tagOrVersion.trim().match(/v?(\d+)\.(\d+)(?:\.(\d+))?(?:-[0-9a-z.-]+)?/i)
  if (!match) return null
  const major = Number(match[1])
  const minor = Number(match[2])
  const patch = Number(match[3] ?? 0)
  const kind: ReleaseKind = minor === 0 && patch === 0 ? 'major' : patch === 0 ? 'minor' : 'patch'
  return { major, version: `${major}.${minor}.${patch}`, kind }
}

export function buildReleaseEventPayload(source: GitHubReleaseEventSource): ReleasePublishedPayload {
  const semver = parseSemverInfo(source.tag) ?? { major: 0, version: source.tag.replace(/^v/i, ''), kind: 'patch' as ReleaseKind }
  const docMajor = semver.major >= 5 ? '5.x' : semver.major === 3 ? '3.x' : '4.x'
  const product = CHANGELOG_PRODUCTS[source.repo]
  const rawBody = (source.body ?? '').trim()
  const body = rawBody.length > MAX_RELEASE_BODY_LENGTH
    ? `${rawBody.slice(0, MAX_RELEASE_BODY_LENGTH)}\n\n… (truncated; read full notes at ${source.url})`
    : rawBody

  return {
    repo: source.repo,
    product,
    tag: source.tag,
    version: semver.version,
    kind: semver.kind,
    title: source.title?.trim() || `${product} ${source.tag}`,
    publishedAt: new Date(source.publishedAt).toISOString(),
    url: source.url,
    upgradeGuideUrl: `${SITE_ORIGIN}/docs/${docMajor}/getting-started/upgrade`,
    changelogUrl: `${SITE_ORIGIN}/changelog`,
    body
  }
}

export function buildBlogEventPayload(source: BlogPostEventSource): BlogPublishedPayload {
  const path = source.path.startsWith('/') ? source.path : `/blog/${source.path}`
  const slug = path.replace(/^\/blog\//, '')

  return {
    slug,
    path,
    title: source.title,
    description: source.description,
    category: source.category || 'Article',
    tags: source.tags ?? [],
    publishedAt: new Date(source.date).toISOString(),
    url: `${SITE_ORIGIN}${path}`,
    rawUrl: `${SITE_ORIGIN}/raw${path}.md`
  }
}

export function matchesReleaseFilter(filter: ReleasePublishedFilter | undefined, payload: ReleasePublishedPayload): boolean {
  if (!filter) return true
  if (filter.repos?.length && !filter.repos.includes(payload.repo)) return false
  if (filter.kinds?.length && !filter.kinds.includes(payload.kind)) return false
  if (filter.minMajor !== undefined) {
    const parsed = parseSemverInfo(payload.version)
    if (!parsed || parsed.major < filter.minMajor) return false
  }
  return true
}

export function matchesBlogFilter(filter: BlogPublishedFilter | undefined, payload: BlogPublishedPayload): boolean {
  if (!filter) return true
  if (filter.categories?.length) {
    const wanted = filter.categories.map(c => c.toLowerCase())
    if (!wanted.includes(payload.category.toLowerCase())) return false
  }
  if (filter.tags?.length) {
    const hay = `${payload.tags.join(' ')} ${payload.title} ${payload.description}`.toLowerCase()
    if (!filter.tags.some(t => hay.includes(t.toLowerCase()))) return false
  }
  return true
}
