import { defineCachedFunction } from 'nitropack/runtime'
import { hash } from 'ohash'
import type { H3Event } from 'h3'
import { z } from 'zod'
import { joinURL, withoutBase } from 'ufo'
import { matchRouteRules } from 'nuxt/server'
import { getAgentDocument } from '#agent-discovery'
import {
  CURRENT_DOCS_VERSION,
  EXAMPLES_PATH_PREFIX,
  docsPathPrefix,
  getVersionByPath,
  isArchivedDocVersion
} from '#shared/utils/docs'
import { docsInstanceKey } from '#shared/utils/content'
import { hasModuleDocs } from '#shared/utils/module-docs'
import { extractFlexibleSections, listMarkdownHeadings, suggestClosestPaths } from '../../../utils/mcp-sections'

const FEDERATED_MCP_HINTS: Array<{ pattern: RegExp, name: string, mcp: string }> = [
  { pattern: /(?:^|\/)(?:ui|form-?field|u-[a-z]+|popover|tooltip|theme)(?:\/|$)/i, name: '@nuxt/ui', mcp: 'https://ui.nuxt.com/mcp' },
  { pattern: /(?:^|\/)content(?:\/|$)/i, name: '@nuxt/content', mcp: 'https://content.nuxt.com/mcp' },
  { pattern: /(?:^|\/)(?:nuxthub|hub)(?:\/|$)/i, name: '@nuxthub/core', mcp: 'https://hub.nuxt.com/mcp' },
  { pattern: /(?:^|\/)(?:seo|sitemap|robots|og-image)(?:\/|$)/i, name: '@nuxtjs/seo', mcp: 'https://nuxtseo.com/mcp' }
]

function normalizeDocPath(raw: string): string {
  let path = raw.trim()
  if (path.startsWith('/raw/')) path = path.slice(4)
  if (path.endsWith('.md')) path = path.slice(0, -3)
  let end = path.length
  while (end > 1 && path.charCodeAt(end - 1) === 47) end--
  if (end !== path.length) path = path.slice(0, end)

  // Common wrong paths seen in production telemetry
  const shortError = path.match(/^\/e\/(NUXT_[EB]\d{1,4})$/i)
  if (shortError) {
    return `${docsPathPrefix(CURRENT_DOCS_VERSION)}/errors/${shortError[1]!.replace(/^NUXT_/i, '').toLowerCase()}`
  }
  const prefixedError = path.match(/^(\/docs\/[^/]+\/errors\/)NUXT_([EB]\d{1,4})$/i)
  if (prefixedError) {
    return `${prefixedError[1]}${prefixedError[2]!.toLowerCase()}`
  }
  const guideErrors = path.match(/^(\/docs\/[^/]+)\/guide\/going-further\/errors$/i)
  if (guideErrors) {
    return `${guideErrors[1]}/getting-started/error-handling`
  }
  const moduleInstall = path.match(/^\/modules\/([a-z0-9-]+)\/(?:installation|getting-started|setup)$/i)
  if (moduleInstall && hasModuleDocs(moduleInstall[1]!)) {
    return `/modules/${moduleInstall[1]}`
  }

  return path
}

function redirectRuleFor(pathname: string): string | undefined {
  const redirect = matchRouteRules(pathname).redirect as { to: string, _redirectStripBase?: string } | undefined
  if (!redirect) return
  if (!redirect.to.endsWith('/**')) return redirect.to

  const base = redirect._redirectStripBase
  const rest = base ? pathname.slice(pathname.length - withoutBase(pathname.toLowerCase(), base.toLowerCase()).length) : pathname
  return joinURL(redirect.to.slice(0, -3), rest)
}

function versionedDocsPath(pathname: string): string | undefined {
  if (!pathname.startsWith('/docs/')) return
  if (getVersionByPath(pathname)) return
  if (pathname === EXAMPLES_PATH_PREFIX || pathname.startsWith(`${EXAMPLES_PATH_PREFIX}/`)) return
  return `${docsPathPrefix(CURRENT_DOCS_VERSION)}${pathname.slice('/docs'.length)}`
}

async function buildNotFoundHint(event: H3Event, originalPath: string, resolvedPath: string): Promise<string> {
  const hints: string[] = []

  // /modules/<slug> where nuxt.com does not host full docs — direct to get-module (and module's own MCP if any)
  const moduleMatch = resolvedPath.match(/^\/modules\/([a-z0-9-]+)/i)
  if (moduleMatch) {
    const slug = moduleMatch[1]!.toLowerCase()
    if (!hasModuleDocs(slug)) {
      const modules = await fetchModules(event).catch(() => undefined) ?? []
      const mod = modules.find(m => m.name.toLowerCase() === slug)
      const mcpHint = mod?.mcp ? ` Its dedicated MCP server is ${mod.mcp}.` : ''
      hints.push(`"${slug}" does not have hosted multi-page docs on nuxt.com; call get-module({ slug: "${slug}" }) for its README and compatibility.${mcpHint}`)
    }
  }

  if (/\/errors\//i.test(resolvedPath)) {
    hints.push('Use diagnose-nuxt-error for Nostics error codes (NUXT_E*/NUXT_B*) and live GitHub issues.')
  }

  const federated = FEDERATED_MCP_HINTS.find(h => h.pattern.test(resolvedPath))
  if (federated && !hints.some(h => h.includes(federated.mcp))) {
    hints.push(`For ${federated.name} docs, connect its MCP server at ${federated.mcp} or call get-module({ slug: "${federated.name}" }).`)
  }

  const version = getVersionByPath(resolvedPath) ?? CURRENT_DOCS_VERSION
  if (!isArchivedDocVersion(version) && typeof listInstancePages === 'function') {
    const pages = await listInstancePages(docsInstanceKey(version)).catch(() => [])
    const closest = suggestClosestPaths(resolvedPath, pages, 3)
    if (closest.length) {
      hints.push(`Closest pages: ${closest.join(', ')}.`)
    }
  }

  return `Documentation page not found: ${originalPath}. ${hints.length ? hints.join(' ') : 'Use search-documentation to find pages by topic.'}`
}

const inputSchema = z.object({
  path: z.string().max(300).describe('Documentation page path (e.g., /docs/4.x/getting-started/introduction)'),
  sections: z.array(z.string()).max(20).optional().describe('Specific h2/h3 section titles to return (e.g., ["Usage", "Server Routes"]).')
})

const getResult = defineCachedFunction(async (event: H3Event, { path, sections }: z.output<typeof inputSchema>) => {
  // Fetch the full markdown so flexible h2/h3 + MDC-badge section extraction works consistently.
  let resolvedPath = normalizeDocPath(path)
  if (!resolvedPath.startsWith('/') || resolvedPath.startsWith('//') || resolvedPath.includes('..')) {
    throw createError({ statusCode: 404, message: await buildNotFoundHint(event, path, resolvedPath) })
  }
  let document = await getAgentDocument(event, resolvedPath, { includeExcluded: true })
  if (!document) {
    // Follow nuxt.config.ts route-rule redirects and resolve unversioned /docs/* paths to the current docs version
    for (let i = 0; i < 3 && !document; i++) {
      const target = redirectRuleFor(resolvedPath) ?? versionedDocsPath(resolvedPath)
      if (!target || target === resolvedPath || !target.startsWith('/') || target.startsWith('//') || target.includes('..')) break
      resolvedPath = target
      document = await getAgentDocument(event, resolvedPath, { includeExcluded: true })
    }
  }
  // Agents often guess `api/utils/use-cookie` for a composable, or the reverse for a util
  const sibling = resolvedPath.replace(/\/api\/(utils|composables)\//, (_, dir) => `/api/${dir === 'utils' ? 'composables' : 'utils'}/`)
  if (!document && sibling !== resolvedPath) {
    document = await getAgentDocument(event, sibling, { includeExcluded: true })
  }
  if (document && 'redirect' in document) {
    document = await getAgentDocument(event, document.redirect, { includeExcluded: true })
  }

  const version = document && !('redirect' in document) ? getVersionByPath(new URL(document.canonicalUrl).pathname) : undefined
  const isArchived = version && isArchivedDocVersion(version)

  if (!document || 'redirect' in document || isArchived) {
    throw createError({ statusCode: 404, message: await buildNotFoundHint(event, path, resolvedPath) })
  }

  let content = document.markdown
  if (sections?.length) {
    const extracted = extractFlexibleSections(content, sections)
    if (extracted.matched) {
      content = extracted.markdown
    } else if (extracted.available.length) {
      return `No section matched ${JSON.stringify(sections)} in ${resolvedPath}.\nAvailable sections: ${extracted.available.join(', ')}.\nCall get-documentation-page again with one of these section titles or omit sections for the full page.`
    }
  }

  // Covers every API page (use-fetch is ~27k characters); only a few long guides go over
  const MAX_CHARS = 30_000
  if (content.length > MAX_CHARS) {
    const headings = listMarkdownHeadings(content)
    const sectionHint = headings.length ? ` Available sections: ${headings.join(', ')}.` : ''
    content = content.slice(0, MAX_CHARS) + `\n\n[Content truncated. Use the sections parameter to request specific sections.${sectionHint}]`
  }

  return content
}, {
  name: 'mcp-get-documentation-page',
  maxAge: 1800,
  swr: false,
  getKey: (event, args) => hash([getRequestURL(event).origin, args])
})

export default defineMcpTool({
  description: `Retrieves a Nuxt docs page by exact path (from search-documentation or list-documentation-pages). Use sections to read specific h2/h3 headings on long pages.

Paths: composables /docs/4.x/api/composables/<kebab>, utils /docs/4.x/api/utils/<kebab>, app/ /docs/4.x/directory-structure/app/<name>, server routes /docs/4.x/directory-structure/server (sections ["Server Routes", "Recipes"]), upgrade /docs/4.x/getting-started/upgrade, rendering /docs/4.x/guide/concepts/rendering, runtimeConfig /docs/4.x/guide/going-further/runtime-config, hydration /docs/4.x/guide/best-practices/hydration.`,
  inputSchema: inputSchema.meta({ examples: [
    { path: '/docs/4.x/getting-started/introduction' },
    { path: '/docs/4.x/directory-structure/app/components', sections: ['Usage'] }
  ] }),
  annotations: {
    readOnlyHint: true,
    openWorldHint: false
  },
  handler: args => getResult(useEvent(), args)
})
