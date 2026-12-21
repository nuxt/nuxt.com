import { defineCachedFunction } from 'nitro/cache'
import { hash } from 'ohash'
import type { H3Event } from 'nitro/h3'
import { z } from 'zod'
import { matchRouteRules, serverFetch } from 'nuxt/server'
import { render } from 'comark/render'
import type { Node } from 'comark'
import type { Module, ModuleHealth } from '#shared/types'
import { hasModuleDocs, moduleDocsPathPrefix } from '#shared/utils/module-docs'

const inputSchema = z.object({
  slug: z.string().describe('Module slug ("ui", "i18n", "image") or npm package name ("@nuxt/ui", "@nuxtjs/i18n")'),
  includeReadme: z.boolean().optional().default(true).describe('Include truncated README markdown (default: true; set false for metadata/compatibility only)')
})

function moduleRedirectFor(pkgOrSlug: string): string | undefined {
  const slug = pkgOrSlug.toLowerCase().replace(/^@(?:nuxtjs|nuxt)\//, '').replace(/^nuxt-/, '')
  if (!slug || slug.includes('/') || slug.includes('..')) return undefined
  try {
    const redirect = matchRouteRules(`/modules/${slug}`).redirect as string | { to?: string } | undefined
    return typeof redirect === 'string' ? redirect : redirect?.to
  } catch {
    return undefined
  }
}

function looseKey(name: string): string {
  return name.toLowerCase().replace(/^@(?:nuxtjs|nuxt)\//, '').replace(/^nuxt-?/, '').replace(/[^a-z0-9]/g, '')
}

function suggestModules(query: string, modules: Module[], limit = 5): string[] {
  const tokens = query.toLowerCase().replace(/^@(?:nuxtjs|nuxt)\//, '').split(/[^a-z0-9]+/).filter(t => t.length >= 2 && t !== 'nuxt')
  if (!tokens.length) return []
  return modules
    .map((m) => {
      const providers = m.providers?.map(p => `${p.name} ${p.label}`).join(' ') ?? ''
      const hay = `${m.name} ${m.npm} ${m.description ?? ''} ${providers}`.toLowerCase()
      let score = 0
      for (const t of tokens) {
        if (m.name.toLowerCase().includes(t) || m.npm.toLowerCase().includes(t)) score += 3
        else if (providers.toLowerCase().includes(t)) score += 2
        else if (hay.includes(t)) score += 1
      }
      return { m, score }
    })
    .filter(e => e.score > 0)
    .sort((a, b) => b.score - a.score)
    .slice(0, limit)
    .map(({ m }) => `${m.name} (${m.npm})`)
}

async function formatReadme(rawReadme: Module['readme']): Promise<string | undefined> {
  if (!rawReadme) return undefined
  let text: string
  if (typeof rawReadme === 'string') {
    text = rawReadme
  } else if (typeof rawReadme === 'object' && 'nodes' in rawReadme && Array.isArray(rawReadme.nodes)) {
    text = await render({ nodes: rawReadme.nodes as Node[] }).catch(() => JSON.stringify(rawReadme))
  } else {
    text = JSON.stringify(rawReadme)
  }
  return text.length > 4_000
    ? text.slice(0, 4_000) + '… [README truncated]'
    : text
}

const getResult = defineCachedFunction(async (event: H3Event, { slug, includeReadme = true }: z.output<typeof inputSchema>) => {
  const normalized = slug.trim().toLowerCase()
  const modules = await fetchModules(event).catch(() => undefined) ?? []
  let matched = modules.find(module =>
    module.npm.toLowerCase() === normalized || module.name.toLowerCase() === normalized
  )
  let redirectNote: string | undefined
  if (!matched) {
    const redirectTo = moduleRedirectFor(normalized)
    if (redirectTo) {
      redirectNote = `Replaced — see https://nuxt.com${redirectTo}`
      const targetSlug = redirectTo.startsWith('/modules/') ? redirectTo.split('/')[2] : undefined
      if (targetSlug) {
        matched = modules.find(module => module.name.toLowerCase() === targetSlug.toLowerCase())
      }
    }
  }
  if (!matched) {
    matched = modules.find(module => looseKey(module.name) === looseKey(normalized))
  }

  const name = matched?.name ?? slug.trim()
  const isSafeSlug = /^[a-z0-9][\w-]*(?:\.[\w-]+)*$/i.test(name)
  let module: Module
  try {
    if (!isSafeSlug) {
      throw createError({ statusCode: 404, message: `Module not found: "${slug}".` })
    }
    const res = await serverFetch(event, `/api/v1/modules/${encodeURIComponent(name)}`, { forwardHeaders: false })
    if (!res.ok) {
      throw createError({ statusCode: res.status, statusMessage: res.statusText })
    }
    module = await (res as Response).json() as Module
  } catch (error: unknown) {
    const err = error as Error & { statusMessage?: string, statusCode?: number }
    const statusCode = err.statusCode ?? 404
    if (statusCode === 404) {
      const suggestions = suggestModules(slug, modules)
      const hint = redirectNote
        ? ` ${redirectNote}.`
        : suggestions.length
          ? ` Closest matches: ${suggestions.join(', ')}.`
          : ' Use list-modules to search available Nuxt modules.'
      throw createError({
        statusCode: 404,
        message: `Module not found: "${slug}".${hint}`
      })
    }
    throw createError({
      statusCode,
      message: err.statusMessage || err.message || `Failed to fetch module: ${slug}`
    })
  }

  const healthMap = await serverFetch(event, '/api/v1/modules/health', { forwardHeaders: false })
    .then(res => res.ok ? res.json() as Promise<Record<string, ModuleHealth>> : undefined)
    .catch(() => undefined)
  const health = (healthMap && Object.hasOwn(healthMap, module.name) ? healthMap[module.name] : undefined) ?? module.health ?? undefined
  const docsPath = hasModuleDocs(module.name) ? moduleDocsPathPrefix(module.name) : undefined
  const readme = includeReadme && !docsPath ? await formatReadme(module.readme) : undefined

  return {
    name: module.name,
    description: module.description,
    npm: module.npm,
    repo: module.repo,
    website: module.website,
    learn_more: module.learn_more,
    category: module.category,
    type: module.type,
    compatibility: module.compatibility,
    ...(redirectNote ? { note: redirectNote } : {}),
    ...(health ? { health: { score: health.score, status: health.status } } : {}),
    ...(module.mcp ? { mcp: module.mcp } : {}),
    ...(docsPath ? { docsPath, docsHint: `Full docs hosted on nuxt.com at ${docsPath} (use search-documentation with scope "modules" or get-documentation-page).` } : {}),
    providers: module.providers?.map(({ name, label, category, docs }) => ({ name, label, category, docs })),
    stats: module.stats ? { version: module.stats.version, downloads: module.stats.downloads, stars: module.stats.stars } : undefined,
    ...(readme ? { readme } : {}),
    url: `https://nuxt.com/modules/${module.name}`
  }
}, {
  name: 'mcp-get-module',
  maxAge: 3600,
  swr: false,
  getKey: (event, args) => hash([getRequestURL(event).origin, args])
})

export default defineMcpTool({
  public: true,
  description: `Retrieves details for one Nuxt module by slug ("ui", "i18n") or npm name ("@nuxt/ui", "@nuxtjs/i18n"): compatibility, version, nuxt.care health, dedicated MCP server URL, providers, hosted docs path, and README. Use list-modules to search when unsure of the name.`,
  inputSchema: inputSchema.meta({ examples: [
    { slug: '@nuxt/ui' },
    { slug: '@nuxtjs/i18n', includeReadme: false }
  ] }),
  annotations: {
    readOnlyHint: true,
    openWorldHint: false
  },
  handler: args => getResult(useEvent(), args)
})
