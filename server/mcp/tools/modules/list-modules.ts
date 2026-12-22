import { defineCachedFunction } from 'nitro/cache'
import { hash } from 'ohash'
import type { H3Event } from 'nitro/h3'
import { serverFetch } from 'nuxt/server'
import { z } from 'zod'
import { isValidRange, rangesIntersect } from 'verkit'
import type { Module, ModuleHealth } from '#shared/types'
import { resolveModuleCategory } from '#shared/utils/modules'
import { hasModuleDocs, moduleDocsPathPrefix } from '#shared/utils/module-docs'

const SEARCH_STOP_WORDS = new Set(['a', 'an', 'and', 'for', 'in', 'module', 'modules', 'nuxt', 'of', 'or', 'the', 'to', 'with'])

function searchTokens(query: string): string[] {
  const raw = query.toLowerCase().replace(/^@(?:nuxtjs|nuxt)\//, '').split(/[\s/_-]+/).filter(Boolean)
  const filtered = raw.filter(t => t.length > 1 && !SEARCH_STOP_WORDS.has(t))
  return filtered.length ? filtered : raw
}

function matchesCompatibility(range: string | undefined, target: '3.x' | '4.x' | '5.x'): boolean {
  if (!range || !isValidRange(range)) return false
  const major = target[0]
  return rangesIntersect(range, `^${major}.0.0`)
}

const inputSchema = z.object({
  search: z.string().optional().describe('Keywords to match name, npm package, description, category, or provider (e.g. "google fonts", "cloudinary", "auth")'),
  category: z.string().optional().describe('Category filter, case-insensitive (e.g. "Authentication", "UI Frameworks", "Backend & Database", "SEO"). Prefer search for keyword discovery.'),
  compatibility: z.enum(['3.x', '4.x', '5.x']).optional().describe('Only modules whose compatibility.nuxt range covers this Nuxt major version'),
  sort: z.enum(['downloads', 'stars', 'publishedAt', 'createdAt']).optional().default('downloads').describe('Sort field (default: downloads)'),
  order: z.enum(['asc', 'desc']).optional().default('desc').describe('Sort order (default: desc)'),
  includeStats: z.boolean().optional().describe('Include full stats object. Defaults to true when sorting by publishedAt or createdAt.')
})

const getResult = defineCachedFunction(async (event: H3Event, { search, category, compatibility, sort = 'downloads', order = 'desc', includeStats }: z.output<typeof inputSchema>) => {
  const withStats = includeStats ?? (sort === 'publishedAt' || sort === 'createdAt')
  const [response, healthMap] = await Promise.all([
    serverFetch(event, '/api/v1/modules', { forwardHeaders: false }).then((res) => {
      if (!res.ok) throw createError({ statusCode: res.status, statusMessage: res.statusText })
      return (res as Response).json() as Promise<{ modules: Module[] }>
    }),
    serverFetch(event, '/api/v1/modules/health', { forwardHeaders: false })
      .then(res => res.ok ? res.json() as Promise<Record<string, ModuleHealth>> : {} as Record<string, ModuleHealth>)
      .catch(() => ({} as Record<string, ModuleHealth>))
  ])

  let modules = response.modules || []

  if (category) {
    const lowerCaseCategory = resolveModuleCategory(category).toLowerCase()
    modules = modules.filter(module =>
      module.category?.toLowerCase() === lowerCaseCategory
      || module.categories?.some(cat => cat.toLowerCase() === lowerCaseCategory)
    )
  }

  if (compatibility) {
    modules = modules.filter(module => matchesCompatibility(module.compatibility?.nuxt, compatibility))
  }

  const tokens = search ? searchTokens(search) : []
  const matchedProviders = (module: Module) => {
    if (!tokens.length || !module.providers?.length) return
    const labels = module.providers
      .filter((provider) => {
        const text = `${provider.name} ${provider.label}`.toLowerCase()
        return tokens.some(t => text.includes(t))
      })
      .map(provider => provider.label)
    return labels.length ? labels : undefined
  }

  let partialMatch = false
  if (tokens.length) {
    const exactQuery = search!.trim().toLowerCase()
    const scored = modules
      .map((module) => {
        const providerText = module.providers?.map(p => `${p.name} ${p.label}`).join(' ') ?? ''
        const haystack = `${module.name} ${module.npm} ${module.description ?? ''} ${module.category ?? ''} ${providerText}`.toLowerCase()
        let hits = 0
        let boost = 0
        if (module.name.toLowerCase() === exactQuery || module.npm.toLowerCase() === exactQuery) boost += 10
        for (const token of tokens) {
          if (haystack.includes(token)) {
            hits++
            if (module.name.toLowerCase().includes(token) || module.npm.toLowerCase().includes(token)) boost += 2
          }
        }
        return { module, hits, boost }
      })
      .filter(entry => entry.hits > 0)

    const allMatched = scored.filter(entry => entry.hits === tokens.length)
    if (allMatched.length) {
      modules = allMatched.sort((a, b) => b.boost - a.boost).map(entry => entry.module)
    } else if (scored.length) {
      partialMatch = true
      modules = scored.sort((a, b) => b.hits - a.hits || b.boost - a.boost).map(entry => entry.module)
    } else {
      modules = []
    }
  }

  if (!partialMatch) {
    modules.sort((a, b) => {
      const aStats = a.stats
      const bStats = b.stats
      if (!aStats && !bStats) return 0
      if (!aStats) return 1
      if (!bStats) return -1

      const aValue = aStats[sort] ?? aStats.downloads
      const bValue = bStats[sort] ?? bStats.downloads
      return order === 'asc'
        ? (aValue > bValue ? 1 : aValue < bValue ? -1 : 0)
        : (aValue < bValue ? 1 : aValue > bValue ? -1 : 0)
    })
  }

  const totalMatches = modules.length

  return {
    modules: modules.slice(0, 20).map((module) => {
      const health = healthMap[module.name]
      const base = {
        name: module.name,
        npm: module.npm,
        type: module.type,
        description: module.description,
        category: module.category,
        compatibility: module.compatibility?.nuxt,
        version: module.stats?.version,
        ...(health ? { health: { score: health.score, status: health.status } } : {}),
        ...(module.mcp ? { mcp: module.mcp } : {}),
        ...(hasModuleDocs(module.name) ? { docsPath: moduleDocsPathPrefix(module.name) } : {}),
        website: module.website,
        repo: module.repo,
        matchedProviders: matchedProviders(module),
        url: `https://nuxt.com/modules/${module.name}`
      }

      if (withStats && module.stats) {
        return { ...base, stats: module.stats }
      }

      return {
        ...base,
        downloads: module.stats?.downloads,
        stars: module.stats?.stars
      }
    }),
    ...(partialMatch ? { partialMatch: true } : {}),
    total: totalMatches
  }
}, {
  name: 'mcp-list-modules',
  maxAge: 3600,
  swr: false,
  getKey: (event, args) => hash([getRequestURL(event).origin, args])
})

export default defineMcpTool({
  public: true,
  description: `Discovers and filters official and community Nuxt modules by keywords, category, or Nuxt compatibility (3.x/4.x/5.x). Returns compatibility ranges, nuxt.care health scores, dedicated module MCP URLs, and hosted docs paths. Prefer get-module when you already know the exact slug or npm name.`,
  inputSchema: inputSchema.meta({ examples: [
    { search: 'auth', compatibility: '4.x' },
    { search: 'google fonts' },
    { category: 'UI Frameworks', sort: 'downloads' }
  ] }),
  annotations: {
    readOnlyHint: true,
    openWorldHint: false
  },
  handler: args => getResult(useEvent(), args)
})
