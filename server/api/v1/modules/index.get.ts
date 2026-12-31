import { z } from 'zod'
import { satisfies } from 'verkit'
import { resolveModuleCategory, supportsNuxt3OrLater } from '#shared/utils/modules'

export default defineCachedEventHandler(async (event) => {
  const { version, category } = await getValidatedQuery(event, z.object({
    version: z.enum(['2', '2-bridge', '3', 'all']).default('3'),
    category: z.string().optional()
  }).parse)
  console.log(`Fetching v${version} modules...${category ? ` for category: ${category}` : ''}`)

  let modules = await fetchModules(event) || []

  if (version !== 'all') {
    const major = (version === '2-bridge' ? '2' : version) satisfies '2' | '3'
    const testableVersion = `${major}.999.999`
    const isDefault = !getQuery(event).version

    // Filter out modules by compatibility
    modules = modules.filter((module) => {
      // Nuxt 2 + bridge
      if (version === '2-bridge' && !module.compatibility.requires?.bridge) {
        return false
      }
      if (isDefault) {
        return supportsNuxt3OrLater(module.compatibility.nuxt)
      }
      return satisfies(testableVersion, module.compatibility.nuxt)
    })
  }

  // Filter by category if provided
  if (category) {
    const lowerCaseCategory = resolveModuleCategory(category).toLowerCase()
    modules = modules.filter((module) => {
      if (module.category && module.category.toLowerCase() === lowerCaseCategory) {
        return true
      }

      if (module.categories && Array.isArray(module.categories)) {
        return module.categories.some(cat => cat.toLowerCase() === lowerCaseCategory)
      }

      return false
    })
  }

  interface MaintainerWithModules {
    name: string
    github: string
    twitter?: string
    bluesky?: string
    modules: string[]
  }

  interface ContributorWithModules {
    id: number
    username: string
    contributions: number
    modules: string[]
  }

  // Health is served separately (/api/v1/modules/health) so nuxt.care latency
  // can't block or poison this list's SWR cache.
  const bulkNpmStats = await npm.fetchBulkPackageStats(modules.map(m => m.npm), 'last-month')
  // Not cached while counts are missing, so the next request fetches more of them.
  if (modules.some(module => !bulkNpmStats[module.npm])) setResponseHeader(event, 'cache-control', 'no-store')

  for (let i = 0; i < modules.length; i += 20) {
    await Promise.all(modules.slice(i, i + 20).map(async (module) => {
      const npmStats = bulkNpmStats[module.npm] ?? null
      const [stats, contributors] = await Promise.all([
        fetchModuleStats(event, module, npmStats),
        fetchModuleContributors(event, module)
      ])
      module.stats = { ...stats, downloads: npmStats?.downloads ?? stats.downloads }
      module.contributors = contributors
    }))
  }

  const maintainers: Record<string, MaintainerWithModules> = {}
  const contributors: Record<string, ContributorWithModules> = {}
  for (const module of modules) {
    if (module.maintainers) {
      for (const maintainer of module.maintainers) {
        maintainers[maintainer.github] ||= { ...maintainer, modules: [] }
        maintainers[maintainer.github]!.modules.push(module.name)
      }
    }
    if (module.contributors) {
      for (const contributor of module.contributors) {
        contributors[contributor.username] ||= { id: contributor.id, username: contributor.username, contributions: 0, modules: [] }
        contributors[contributor.username]!.modules.push(module.name)
        contributors[contributor.username]!.contributions += contributor.contributions || 0
      }
    }
  }

  return {
    version,
    category: category || null,
    generatedAt: new Date().toISOString(),
    stats: {
      downloads: modules.reduce((acc, module) => acc + (module.stats?.downloads || 0), 0),
      stars: modules.reduce((acc, module) => acc + (module.stats?.stars || 0), 0),
      maintainers: Object.keys(maintainers).length,
      contributors: Object.keys(contributors).length,
      modules: modules.length
    },
    maintainers: Object.values(maintainers).sort((a, b) => b.modules.length - a.modules.length),
    contributors: Object.values(contributors).sort((a, b) => b.modules.length - a.modules.length),
    modules
  }
}, {
  // Bumped when the payload changes: `modules` entries predate `providers`.
  name: 'modules-list:v2',
  swr: true,
  getKey(event) {
    const query = getQuery(event)
    return `${query?.version || 'default'}-${query?.category || 'all'}`
  },
  maxAge: 60 * 60 // 1 hour
})
