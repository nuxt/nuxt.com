import { defineCachedFunction } from 'nitro/cache'
import { hash } from 'ohash'
import type { H3Event } from 'nitro/h3'
import { z } from 'zod'
import { joinURL, withoutBase, withoutTrailingSlash } from 'ufo'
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
import { listMarkdownHeadings, suggestClosestPaths } from '../../../utils/mcp-sections'

function normalizeDocPath(raw: string): string {
  let path = raw.trim()
  if (path.startsWith('/raw/')) path = path.slice(4)
  if (path.endsWith('.md')) path = path.slice(0, -3)
  return withoutTrailingSlash(path)
}

function redirectRuleFor(pathname: string): string | undefined {
  const redirect = matchRouteRules(pathname).redirect as string | { to: string, base?: string } | undefined
  if (!redirect) return
  const to = typeof redirect === 'string' ? redirect : redirect.to
  if (!to.endsWith('/**')) return to

  const base = typeof redirect === 'string' ? undefined : redirect.base
  const rest = base ? pathname.slice(pathname.length - withoutBase(pathname.toLowerCase(), base.toLowerCase()).length) : pathname
  return joinURL(to.slice(0, -3), rest)
}

function versionedDocsPath(pathname: string): string | undefined {
  if (!pathname.startsWith('/docs/')) return
  if (getVersionByPath(pathname)) return
  if (pathname === EXAMPLES_PATH_PREFIX || pathname.startsWith(`${EXAMPLES_PATH_PREFIX}/`)) return
  return `${docsPathPrefix(CURRENT_DOCS_VERSION)}${pathname.slice('/docs'.length)}`
}

async function buildNotFoundHint(event: H3Event, originalPath: string, resolvedPath: string): Promise<string> {
  const hints: string[] = []
  const segments = resolvedPath.toLowerCase().split('/').filter(Boolean)
  const modules = await fetchModules(event).catch(() => []) ?? []

  if (segments[0] === 'modules' && segments[1] && !hasModuleDocs(segments[1])) {
    const mod = modules.find(m => m.name.toLowerCase() === segments[1])
    const mcpHint = mod?.mcp ? ` Its dedicated MCP server is ${mod.mcp}.` : ''
    hints.push(`"${segments[1]}" does not have hosted multi-page docs on nuxt.com; call get-module({ slug: "${segments[1]}" }) for its README and compatibility.${mcpHint}`)
  } else {
    const mcpMod = modules.find(m => m.mcp && segments.includes(m.name.toLowerCase()))
    if (mcpMod) {
      hints.push(`For ${mcpMod.npm} docs, connect its MCP server at ${mcpMod.mcp} or call get-module({ slug: "${mcpMod.npm}" }).`)
    }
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
  sections: z.array(z.string()).max(20).optional().describe('Specific h2 section titles to return (e.g., ["Usage", "Server Routes"]).')
})

const getResult = defineCachedFunction(async (event: H3Event, { path, sections }: z.output<typeof inputSchema>) => {
  let resolvedPath = normalizeDocPath(path)
  if (!resolvedPath.startsWith('/') || resolvedPath.startsWith('//') || resolvedPath.includes('..')) {
    throw createError({ statusCode: 404, message: await buildNotFoundHint(event, path, resolvedPath) })
  }
  let document = await getAgentDocument(event, resolvedPath, { sections, includeExcluded: true })
  if (!document) {
    // Follow nuxt.config.ts route-rule redirects and resolve unversioned /docs/* paths to the current docs version
    for (let i = 0; i < 3 && !document; i++) {
      const target = redirectRuleFor(resolvedPath) ?? versionedDocsPath(resolvedPath)
      if (!target || target === resolvedPath || !target.startsWith('/') || target.startsWith('//') || target.includes('..')) break
      resolvedPath = target
      document = await getAgentDocument(event, resolvedPath, { sections, includeExcluded: true })
    }
  }
  // Agents often guess `api/utils/use-cookie` for a composable, or the reverse for a util
  const sibling = resolvedPath.replace(/\/api\/(utils|composables)\//, (_, dir) => `/api/${dir === 'utils' ? 'composables' : 'utils'}/`)
  if (!document && sibling !== resolvedPath) {
    document = await getAgentDocument(event, sibling, { sections, includeExcluded: true })
  }
  if (document && 'redirect' in document) {
    document = await getAgentDocument(event, document.redirect, { sections, includeExcluded: true })
  }

  const version = document && !('redirect' in document) ? getVersionByPath(new URL(document.canonicalUrl).pathname) : undefined
  const isArchived = version && isArchivedDocVersion(version)

  if (!document || 'redirect' in document || isArchived) {
    throw createError({ statusCode: 404, message: await buildNotFoundHint(event, path, resolvedPath) })
  }

  let content = document.markdown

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
  public: true,
  description: `Retrieves a Nuxt docs page by exact path (from search-documentation or list-documentation-pages). Use sections to read specific h2 headings on long pages.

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
