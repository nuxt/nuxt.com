import { defineCachedFunction } from 'nitropack/runtime'
import { hash } from 'ohash'
import type { H3Event } from 'h3'
import { z } from 'zod'
import { matchRouteRules } from 'nuxt/server'
import { getAgentDocument } from '#agent-discovery'
import { extractFlexibleSections, suggestClosestPaths } from '../../../utils/mcp-sections'

const PATH_ALIASES = new Map<string, string>([
  ['/deploy/aws', '/deploy/aws-amplify'],
  ['/deploy/cloudflare-pages', '/deploy/cloudflare'],
  ['/deploy/cloudflare-workers', '/deploy/cloudflare']
])

function trimTrailingSlashes(value: string): string {
  let end = value.length
  while (end > 1 && value.charCodeAt(end - 1) === 47) end--
  return end === value.length ? value : value.slice(0, end)
}

function normalizeDeployPath(raw: string): string {
  let value = trimTrailingSlashes(raw.trim())
  if (value.endsWith('.md')) value = value.slice(0, -3)
  // Allow bare provider slugs like "cloudflare" or "vercel"
  if (value && !value.startsWith('/')) value = `/deploy/${value}`
  return PATH_ALIASES.get(value.toLowerCase()) ?? value
}

const inputSchema = z.object({
  path: z.string().max(200).describe('Deploy provider path or slug (e.g. "/deploy/vercel" or "cloudflare")'),
  sections: z.array(z.string()).max(20).optional().describe('Specific h2/h3 section titles to return.')
})

const getResult = defineCachedFunction(async (event: H3Event, { path, sections }: z.output<typeof inputSchema>) => {
  const resolved = normalizeDeployPath(path)
  const isDeployPath = resolved.startsWith('/deploy/') && !resolved.includes('..')
  let document = isDeployPath ? await getAgentDocument(event, resolved) : null

  if (!document && isDeployPath) {
    const redirect = matchRouteRules(resolved).redirect as { to?: string } | undefined
    if (redirect?.to?.startsWith('/deploy/') && !redirect.to.includes('..')) {
      document = await getAgentDocument(event, redirect.to)
    }
  }

  if (!document || 'redirect' in document) {
    let suggestion = ''
    if (typeof listInstancePages === 'function') {
      const providers = await listInstancePages('site', { dir: '/deploy' }).catch(() => [])
      const closest = suggestClosestPaths(resolved, providers, 3)
      if (closest.length) suggestion = ` Closest providers: ${closest.join(', ')}.`
    }
    throw createError({
      statusCode: 404,
      message: `Deploy provider not found: ${path}. Use list-deploy-providers to list available providers.${suggestion}`
    })
  }

  if (sections?.length) {
    const extracted = extractFlexibleSections(document.markdown, sections)
    if (extracted.matched) return extracted.markdown
    if (extracted.available.length) {
      return `No section matched ${JSON.stringify(sections)} in ${resolved}.\nAvailable sections: ${extracted.available.join(', ')}.`
    }
  }

  return document.markdown
}, {
  name: 'mcp-get-deploy-provider',
  maxAge: 3600,
  swr: false,
  getKey: (event, args) => hash([getRequestURL(event).origin, args])
})

export default defineMcpTool({
  description: `Retrieves the deployment guide for one hosting provider by path or slug (e.g. "/deploy/vercel", "cloudflare", "netlify", "aws-amplify", "docker"). Use list-deploy-providers to compare options.`,
  inputSchema: inputSchema.meta({ examples: [
    { path: '/deploy/vercel' },
    { path: 'cloudflare', sections: ['Setup'] }
  ] }),
  annotations: {
    readOnlyHint: true,
    openWorldHint: false
  },
  handler: args => getResult(useEvent(), args)
})
