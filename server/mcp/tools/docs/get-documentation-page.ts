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

const inputSchema = z.object({
  path: z.string().describe('The path to the documentation page (e.g., /docs/4.x/getting-started/introduction)'),
  sections: z.array(z.string()).optional().describe('Specific h2 section titles to return (e.g., ["Usage", "API"]). If omitted, returns full documentation.')
})

const getResult = defineCachedFunction(async (event: H3Event, { path, sections }: z.output<typeof inputSchema>) => {
  // Resolved in-process by the same adapter `/raw/**.md` uses, so the tool
  // returns the bytes the URL does. A path naming a section resolves to its
  // first document, which is what following the raw route's redirect does.
  // `includeExcluded` because this tool deliberately serves the nightly
  // version that `excludePrefixes` keeps out of the public listings.
  let resolvedPath = path
  let document = await getAgentDocument(event, resolvedPath, { sections, includeExcluded: true })
  if (!document) {
    // Follow nuxt.config.ts route-rule redirects and resolve unversioned /docs/* paths to the current docs version
    for (let i = 0; i < 3 && !document; i++) {
      const target = redirectRuleFor(resolvedPath) ?? versionedDocsPath(resolvedPath)
      if (!target || target === resolvedPath || !target.startsWith('/')) break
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
    throw createError({ statusCode: 404, message: `Documentation page not found: ${path}. Use search-documentation to find pages by topic.` })
  }

  let content = document.markdown
  // Covers every API page (use-fetch is ~27k characters); only a few long guides go over
  const MAX_CHARS = 30_000
  if (content.length > MAX_CHARS) {
    content = content.slice(0, MAX_CHARS) + '\n\n[Content truncated. Use the sections parameter to request specific h2 sections.]'
  }

  return content
}, {
  name: 'mcp-get-documentation-page',
  maxAge: 1800,
  swr: false,
  getKey: (event, args) => hash([getRequestURL(event).origin, args])
})

export default defineMcpTool({
  description: `Retrieves the full content of a Nuxt docs page by its path.

WHEN TO USE: When you know the EXACT path of a documentation page, for example one returned by search-documentation or list-documentation-pages, or one of the common pages below.
WHEN NOT TO USE: For a question or topic, use search-documentation first: it searches page content and returns the matching sections. Don't guess paths.

PATHS: Composables are /docs/4.x/api/composables/<kebab-name> (useFetch → use-fetch), utils /docs/4.x/api/utils/<kebab-name>, and the app/ directory /docs/4.x/directory-structure/app/<name>.

SERVER ROUTES: How server/api and server/routes file names map to routes, HTTP method suffixes (.get.ts, .post.ts), dynamic parameters ([id].ts) and catch-all routes are all on "/docs/4.x/directory-structure/server". Pass sections ["Server Routes", "Recipes"] to get them in one call.

COMMON PAGES (Nuxt 4.x):
- "/docs/4.x/getting-started/introduction", "/docs/4.x/getting-started/installation"
- "/docs/4.x/getting-started/upgrade" - upgrade from Nuxt 3
- "/docs/4.x/getting-started/data-fetching", "/docs/4.x/api/composables/use-fetch", "/docs/4.x/api/composables/use-async-data"
- "/docs/4.x/getting-started/state-management", "/docs/4.x/getting-started/error-handling", "/docs/4.x/getting-started/seo-meta"
- "/docs/4.x/guide/concepts/rendering" - SSR, SSG, hybrid rendering and route rules
- "/docs/4.x/guide/going-further/runtime-config" - runtimeConfig and environment variables
- "/docs/4.x/guide/best-practices/hydration" - hydration mismatches
- "/docs/4.x/directory-structure/app/pages", "/docs/4.x/directory-structure/app/components", "/docs/4.x/directory-structure/app/composables", "/docs/4.x/directory-structure/app/middleware", "/docs/4.x/directory-structure/server"`,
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
