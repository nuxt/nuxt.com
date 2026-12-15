import { defineCachedFunction } from 'nitropack/runtime'
import { hash } from 'ohash'
import type { H3Event } from 'h3'
import { z } from 'zod'
import { isValidRange, rangesIntersect } from 'verkit'
import type { ModuleHealth } from '#shared/types'
import { hasModuleDocs, moduleDocsPathPrefix } from '#shared/utils/module-docs'

const DEPRECATED_PACKAGES: Record<string, { replacement: string, reason: string }> = {
  '@nuxtjs/google-fonts': { replacement: '@nuxt/fonts', reason: 'Superseded by @nuxt/fonts (built-in Google Fonts provider).' },
  'nuxt-google-fonts': { replacement: '@nuxt/fonts', reason: 'Superseded by @nuxt/fonts.' },
  '@nuxt/ui-pro': { replacement: '@nuxt/ui', reason: 'Merged into @nuxt/ui v4.' },
  '@nuxtjs/mdc': { replacement: '@comark/nuxt', reason: 'Replaced by @comark/nuxt for modern MDC / AI streaming.' },
  'nuxt-icon': { replacement: '@nuxt/icon', reason: 'Official replacement is @nuxt/icon.' }
}

export interface ConfigHazard {
  code: string
  severity: 'error' | 'warning'
  message: string
  fix: string
}

function extractObjectBlock(source: string, startPattern: RegExp): string | undefined {
  const match = startPattern.exec(source)
  if (!match) return undefined
  const start = match.index + match[0].length
  let depth = 1
  let i = start
  while (i < source.length && depth > 0) {
    const ch = source[i]!
    const next = source[i + 1]
    if (ch === '/' && next === '/') {
      const nl = source.indexOf('\n', i + 2)
      i = nl === -1 ? source.length : nl + 1
      continue
    }
    if (ch === '/' && next === '*') {
      const close = source.indexOf('*/', i + 2)
      i = close === -1 ? source.length : close + 2
      continue
    }
    if (ch === '\'' || ch === '"' || ch === '`') {
      i++
      while (i < source.length) {
        if (source[i] === '\\') {
          i += 2
          continue
        }
        if (source[i] === ch) {
          i++
          break
        }
        i++
      }
      continue
    }
    if (ch === '{') depth++
    else if (ch === '}') depth--
    i++
  }
  return source.slice(start, Math.max(start, i - 1))
}

export function detectConfigHazards(
  nuxtConfig: string,
  dependencies: Record<string, string>,
  target: '4.x' | 'nitro-v3' | '5.x'
): ConfigHazard[] {
  const hazards: ConfigHazard[] = []
  const nitroV3 = target === 'nitro-v3' || target === '5.x' || /\bnitroLegacy\s*:\s*false\b/.test(nuxtConfig)

  if (!/\bcompatibilityDate\s*:/.test(nuxtConfig)) {
    hazards.push({
      code: 'NUXT_B5001',
      severity: 'warning',
      message: 'nuxt.config.ts does not set compatibilityDate.',
      fix: 'Add compatibilityDate (e.g. compatibilityDate: \'2026-01-14\') so Nitro and Nuxt lock runtime defaults.'
    })
  }

  if (/\bnitroLegacy\s*:/.test(nuxtConfig)) {
    const expBlock = extractObjectBlock(nuxtConfig, /\bexperimental\s*:\s*\{/)
    if (expBlock && /\bnitroLegacy\s*:/.test(expBlock)) {
      hazards.push({
        code: 'NITRO_LEGACY_NESTED',
        severity: 'error',
        message: 'nitroLegacy is a top-level Nuxt config option, not under experimental.',
        fix: 'Move nitroLegacy: false to the top level of defineNuxtConfig({ nitroLegacy: false }).'
      })
    }
  }

  if (nitroV3) {
    if (!dependencies.nitro) {
      hazards.push({
        code: 'NITRO_V3_MISSING_DEP',
        severity: 'error',
        message: 'Nitro v3 (nitroLegacy: false / Nuxt 5) requires declaring "nitro" directly in package.json (and any server imports like h3/ufo).',
        fix: 'Add "nitro" (and any packages imported directly in server/) to dependencies in package.json.'
      })
    }
    const routeRulesBlock = extractObjectBlock(nuxtConfig, /\brouteRules\s*:\s*\{/)
    if (routeRulesBlock) {
      const quotedKeys = routeRulesBlock.matchAll(/['"`]([^'"`\n]+)['"`]\s*:/g)
      let hasMultiWildcard = false
      for (const [, key] of quotedKeys) {
        if (key && key.includes('/*/') && key.slice(key.indexOf('/*/') + 3).includes('*')) {
          hasMultiWildcard = true
          break
        }
      }
      if (hasMultiWildcard) {
        hazards.push({
          code: 'NUXT_B4029',
          severity: 'error',
          message: 'Multi-wildcard routeRules pattern (e.g. /api/*/items/**) is invalid in Nitro v3.',
          fix: 'Simplify routeRules to a single trailing wildcard (/api/**) or explicit route handlers.'
        })
      }
    }
  }

  if (/\brollupOptions\b/.test(nuxtConfig)) {
    hazards.push({
      code: 'VITE8_ROLLUP_OPTIONS',
      severity: 'warning',
      message: 'vite.build.rollupOptions is deprecated in Vite 8 (Rolldown, default in Nuxt 4.5+).',
      fix: 'Migrate to vite.build.rolldownOptions (and output.codeSplitting instead of object manualChunks).'
    })
  }

  if (/\bmanualChunks\s*:\s*\{/.test(nuxtConfig)) {
    hazards.push({
      code: 'VITE8_MANUAL_CHUNKS',
      severity: 'error',
      message: 'Object-form manualChunks is removed in Vite 8 / Rolldown.',
      fix: 'Replace with vite.build.rolldownOptions.output.codeSplitting.groups.'
    })
  }

  if (/\bdevSourcemap\s*:/.test(nuxtConfig)) {
    hazards.push({
      code: 'VITE8_DEV_SOURCEMAP',
      severity: 'warning',
      message: 'vite.css.devSourcemap triggers deprecation warnings in Vite 8.',
      fix: 'Remove css.devSourcemap unless needed; Vite 8 manages CSS sourcemaps automatically.'
    })
  }

  return hazards
}

const inputSchema = z.object({
  dependencies: z.record(z.string(), z.string()).describe('Map of package names to version ranges from package.json (dependencies + devDependencies)'),
  nuxtConfig: z.string().max(40_000).optional().describe('Optional nuxt.config.ts contents to check for Nuxt 4.7 / Nitro v3 / Vite 8 config hazards'),
  target: z.enum(['4.x', 'nitro-v3', '5.x']).optional().default('4.x').describe('Target Nuxt/Nitro version to audit against (default: 4.x)')
})

const getResult = defineCachedFunction(async (event: H3Event, { dependencies, nuxtConfig, target = '4.x' }: z.output<typeof inputSchema>) => {
  const [registry, healthMap] = await Promise.all([
    fetchModules(event),
    Promise.resolve($fetch<Record<string, ModuleHealth>>('/api/v1/modules/health')).catch(() => ({} as Record<string, ModuleHealth>))
  ])
  if (!registry) {
    throw createError({ statusCode: 503, message: 'Module registry unavailable' })
  }

  const byNpm = new Map(registry.map(m => [m.npm.toLowerCase(), m]))
  const targetMajor = target === '5.x' ? '^5.0.0' : '^4.0.0'

  const modules: Array<{
    npm: string
    installed: string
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
    const deprecated = DEPRECATED_PACKAGES[lower]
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

    const health = healthMap[reg.name]
    const range = reg.compatibility?.nuxt
    const intersects = !!range && isValidRange(range) && rangesIntersect(range, targetMajor)
    // Separate stale registry compatibility metadata on healthy modules (nuxt.care score >= 70) from true blockers
    const status = intersects
      ? 'compatible'
      : (health && health.score >= 70 ? 'verify-compat' : 'incompatible')

    let note: string | undefined
    if (status === 'verify-compat') {
      note = `Registry compatibility.nuxt ("${range}") predates ${target}, but nuxt.care health is ${health!.status} (${health!.score}/100); verify latest release notes.`
    } else if (health && (health.status === 'degraded' || health.status === 'critical')) {
      note = `nuxt.care reports ${health.status} health (${health.score}/100).`
    }

    modules.push({
      npm: reg.npm,
      installed,
      slug: reg.name,
      status,
      compatRange: range,
      ...(health ? { health: { score: health.score, status: health.status } } : {}),
      ...(hasModuleDocs(reg.name) ? { docsPath: moduleDocsPathPrefix(reg.name) } : {}),
      ...(note ? { note } : {})
    })

    if (reg.mcp) {
      recommendedMcps.push({ npm: reg.npm, mcp: reg.mcp })
    }
  }

  const configHazards = nuxtConfig ? detectConfigHazards(nuxtConfig, dependencies, target) : []

  const summary = {
    nuxtInstalled: dependencies.nuxt ?? null,
    target,
    modulesChecked: modules.length,
    compatible: modules.filter(m => m.status === 'compatible').length,
    verifyCompat: modules.filter(m => m.status === 'verify-compat').length,
    incompatible: modules.filter(m => m.status === 'incompatible').length,
    deprecated: modules.filter(m => m.status === 'deprecated').length,
    configHazards: configHazards.length
  }

  return {
    summary,
    modules,
    ...(configHazards.length ? { configHazards } : {}),
    ...(recommendedMcps.length ? { recommendedMcps } : {})
  }
}, {
  name: 'mcp-audit-nuxt-project',
  maxAge: 600,
  swr: false,
  getKey: (event, args) => hash([getRequestURL(event).origin, args])
})

export default defineMcpTool({
  description: `Audits a Nuxt project's package.json dependencies and optional nuxt.config.ts against Nuxt 4.x, Nitro v3, or Nuxt 5.x in one call. Checks all installed Nuxt modules against the live registry and nuxt.care health, flags deprecated packages and config hazards (NUXT_B4029/B5001, Vite 8 Rolldown), and lists dedicated MCP servers for installed modules.`,
  inputSchema: inputSchema.meta({ examples: [
    { dependencies: { 'nuxt': '^4.6.4', '@nuxt/ui': '^4.11.0', '@nuxtjs/google-fonts': '^3.2.0' }, target: '4.x' }
  ] }),
  annotations: {
    readOnlyHint: true,
    openWorldHint: false
  },
  handler: args => getResult(useEvent(), args)
})
