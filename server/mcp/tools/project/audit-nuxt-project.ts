import type { H3Event } from 'h3'
import { z } from 'zod'
import { isValid, isValidRange, rangesIntersect, satisfies } from 'verkit'
import type { Module, ModuleHealth } from '#shared/types'
import { hasModuleDocs, moduleDocsPathPrefix } from '#shared/utils/module-docs'

const DEPRECATED_PACKAGES = new Map<string, { replacement: string, reason: string }>([
  ['@nuxtjs/google-fonts', { replacement: '@nuxt/fonts', reason: 'Superseded by @nuxt/fonts (built-in Google Fonts provider).' }],
  ['nuxt-google-fonts', { replacement: '@nuxt/fonts', reason: 'Superseded by @nuxt/fonts.' }],
  ['@nuxt/ui-pro', { replacement: '@nuxt/ui', reason: 'Merged into @nuxt/ui v4.' }],
  ['@nuxtjs/mdc', { replacement: '@comark/nuxt', reason: 'Replaced by @comark/nuxt for modern MDC / AI streaming.' }],
  ['nuxt-icon', { replacement: '@nuxt/icon', reason: 'Official replacement is @nuxt/icon.' }]
])

const inputSchema = z.object({
  dependencies: z.record(z.string().max(214), z.string().max(100))
    .refine(deps => Object.keys(deps).length <= 500, 'Too many dependencies (max 500)')
    .describe('Map of package names to version ranges from package.json (dependencies + devDependencies)'),
  target: z.enum(['4.x', '5.x']).optional().default('4.x').describe('Target Nuxt major version to audit against (default: 4.x)')
})

async function loadRegistryModules(event: H3Event): Promise<Module[] | undefined> {
  const full = await Promise.resolve($fetch<{ modules?: Module[] }>('/api/v1/modules?version=all')).catch(() => undefined)
  return full?.modules?.length ? full.modules : await fetchModules(event)
}

async function auditProject(event: H3Event, { dependencies, target = '4.x' }: z.output<typeof inputSchema>) {
  const [registry, healthMap] = await Promise.all([
    loadRegistryModules(event),
    Promise.resolve($fetch<Record<string, ModuleHealth>>('/api/v1/modules/health')).catch(() => ({} as Record<string, ModuleHealth>))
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
    const deprecated = DEPRECATED_PACKAGES.get(lower)
    const reg = byNpm.get(lower)

    if (deprecated) {
      modules.push({
        npm: pkg,
        installed,
        slug: reg?.name,
        status: 'deprecated',
        note: `${deprecated.reason} Migrate to ${deprecated.replacement}.`
      })
      continue
    }
    if (!reg) continue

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
