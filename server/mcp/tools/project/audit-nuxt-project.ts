import type { H3Event } from 'nitro/h3'
import { z } from 'zod'
import { matchRouteRules, serverFetch } from 'nuxt/server'
import { isValid, isValidRange, rangesIntersect, satisfies } from 'verkit'
import type { Module, ModuleHealth } from '#shared/types'
import { hasModuleDocs, moduleDocsPathPrefix } from '#shared/utils/module-docs'

function deprecatedRedirectFor(pkg: string): string | undefined {
  if (!/^@(?:nuxtjs|nuxt)\//i.test(pkg) && !/^nuxt-/i.test(pkg)) return undefined
  const slug = pkg.toLowerCase().replace(/^@(?:nuxtjs|nuxt)\//, '').replace(/^nuxt-/, '')
  if (!slug || slug.includes('/') || slug.includes('..')) return undefined
  try {
    const redirect = matchRouteRules(`/modules/${slug}`).redirect as string | { to?: string } | undefined
    return typeof redirect === 'string' ? redirect : redirect?.to
  } catch {
    return undefined
  }
}

const inputSchema = z.object({
  dependencies: z.record(z.string().max(214), z.string().max(100))
    .refine(deps => Object.keys(deps).length <= 500, 'Too many dependencies (max 500)')
    .describe('Map of package names to version ranges from package.json (dependencies + devDependencies)'),
  target: z.enum(['4.x', '5.x']).optional().default('4.x').describe('Target Nuxt major version to audit against (default: 4.x)')
})

async function loadRegistryModules(event: H3Event): Promise<Module[] | undefined> {
  const full = await serverFetch(event, '/api/v1/modules?version=all', { forwardHeaders: false })
    .then(res => res.ok ? (res as Response).json() as Promise<{ modules?: Module[] }> : undefined)
    .catch(() => undefined)
  return full?.modules?.length ? full.modules : await fetchModules(event)
}

async function auditProject(event: H3Event, { dependencies, target = '4.x' }: z.output<typeof inputSchema>) {
  const [registry, healthMap] = await Promise.all([
    loadRegistryModules(event),
    serverFetch(event, '/api/v1/modules/health', { forwardHeaders: false })
      .then(res => res.ok ? res.json() as Promise<Record<string, ModuleHealth>> : {} as Record<string, ModuleHealth>)
      .catch(() => ({} as Record<string, ModuleHealth>))
  ])
  if (!registry) {
    throw createError({ statusCode: 503, message: 'Module registry unavailable' })
  }

  const byNpm = new Map(registry.map(m => [m.npm.toLowerCase(), m]))
  const targetMajor = `^${target[0]}.0.0`

  const modules: Array<{
    npm: string
    installed: string
    latestVersion?: string
    slug?: string
    status: 'compatible' | 'verify-compat' | 'incompatible' | 'deprecated'
    compatRange?: string
    health?: { score: number, status: string }
    docsPath?: string
    note?: string
  }> = []
  const recommendedMcps: Array<{ npm: string, mcp: string }> = []

  for (const [pkg, installed] of Object.entries(dependencies)) {
    const lower = pkg.toLowerCase()
    const reg = byNpm.get(lower)

    if (!reg) {
      const redirectTo = deprecatedRedirectFor(pkg)
      if (redirectTo) {
        modules.push({
          npm: pkg,
          installed,
          status: 'deprecated',
          note: `Replaced — see https://nuxt.com${redirectTo}`
        })
      }
      continue
    }

    const health = Object.hasOwn(healthMap, reg.name) ? healthMap[reg.name] : undefined
    const range = reg.compatibility?.nuxt
    const rawVersion = reg.stats?.version
    // fetchModuleStats uses '0.0.0' as a failure sentinel when npm lookup fails
    const latestVersion = rawVersion && rawVersion !== '0.0.0' && isValid(rawVersion) ? rawVersion : undefined
    const trimmed = installed.trim()
    const matchesLatest = trimmed === 'latest' || trimmed === '*'
      || (Boolean(latestVersion) && isValidRange(trimmed) && satisfies(latestVersion!, trimmed))
    const latestIntersects = !!range && isValidRange(range) && rangesIntersect(range, targetMajor)

    let status: 'compatible' | 'verify-compat' | 'incompatible'
    let note: string | undefined
    if (latestIntersects && matchesLatest) {
      status = 'compatible'
    } else if (latestIntersects) {
      status = 'verify-compat'
      note = latestVersion
        ? `Installed "${installed}" does not cover latest "${latestVersion}"; registry compatibility.nuxt ("${range}") reflects latest only.`
        : `Registry compatibility.nuxt ("${range}") reflects the latest release; verify that "${installed}" supports ${target}.`
    } else if (health && health.score >= 70) {
      status = 'verify-compat'
      note = `Registry compatibility.nuxt ("${range}") predates ${target}, but nuxt.care health is ${health.status} (${health.score}/100).`
    } else {
      status = 'incompatible'
    }

    if (!note && health && (health.status === 'degraded' || health.status === 'critical')) {
      note = `nuxt.care reports ${health.status} health (${health.score}/100).`
    }

    modules.push({
      npm: reg.npm,
      installed,
      ...(latestVersion ? { latestVersion } : {}),
      slug: reg.name,
      status,
      compatRange: range,
      ...(health ? { health: { score: health.score, status: health.status } } : {}),
      ...(hasModuleDocs(reg.name) ? { docsPath: moduleDocsPathPrefix(reg.name) } : {}),
      ...(note ? { note } : {})
    })
    if (reg.mcp) recommendedMcps.push({ npm: reg.npm, mcp: reg.mcp })
  }

  return {
    summary: {
      nuxtInstalled: Object.hasOwn(dependencies, 'nuxt') ? dependencies.nuxt ?? null : null,
      target,
      modulesChecked: modules.length,
      compatible: modules.filter(m => m.status === 'compatible').length,
      verifyCompat: modules.filter(m => m.status === 'verify-compat').length,
      incompatible: modules.filter(m => m.status === 'incompatible').length,
      deprecated: modules.filter(m => m.status === 'deprecated').length
    },
    modules,
    ...(recommendedMcps.length ? { recommendedMcps } : {})
  }
}

export default defineMcpTool({
  public: true,
  description: `Audits a Nuxt project's package.json dependencies against Nuxt 4.x or 5.x in one call. Checks installed Nuxt modules against the live registry and nuxt.care health, flags deprecated packages, and lists dedicated MCP servers for installed modules.`,
  inputSchema: inputSchema.meta({ examples: [
    { dependencies: { 'nuxt': '^4.6.4', '@nuxt/ui': '^4.11.0', '@nuxtjs/google-fonts': '^3.2.0' }, target: '4.x' }
  ] }),
  annotations: {
    readOnlyHint: true,
    openWorldHint: false
  },
  handler: args => auditProject(useEvent(), args)
})
