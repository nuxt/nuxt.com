import { defineCachedFunction } from 'nitro/cache'
import { hash } from 'ohash'
import type { H3Event } from 'nitro/h3'
import { z } from 'zod'
import { withoutTrailingSlash } from 'ufo'
import { matchRouteRules } from 'nuxt/server'
import { getAgentDocument } from '#agent-discovery'
import { suggestClosestPaths } from '../../../utils/mcp-sections'

function normalizeDeployPath(raw: string): string {
  let value = withoutTrailingSlash(raw.trim())
  if (value.endsWith('.md')) value = value.slice(0, -3)
  if (value && !value.startsWith('/')) value = `/deploy/${value}`
  return value
}

const inputSchema = z.object({
  path: z.string().max(200).describe('Deploy provider path or slug (e.g. "/deploy/vercel" or "cloudflare")'),
  sections: z.array(z.string()).max(20).optional().describe('Specific h2 section titles to return.')
})

const getResult = defineCachedFunction(async (event: H3Event, { path, sections }: z.output<typeof inputSchema>) => {
  const resolved = normalizeDeployPath(path)
  const isDeployPath = resolved.startsWith('/deploy/') && !resolved.includes('..')
  let document = isDeployPath ? await getAgentDocument(event, resolved, { sections }) : null

  if (!document && isDeployPath) {
    const redirect = matchRouteRules(resolved).redirect as { to?: string } | undefined
    if (redirect?.to?.startsWith('/deploy/') && !redirect.to.includes('..')) {
      document = await getAgentDocument(event, redirect.to, { sections })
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

  return document.markdown
}, {
  name: 'mcp-get-deploy-provider',
  maxAge: 3600,
  swr: false,
  getKey: (event, args) => hash([getRequestURL(event).origin, args])
})

export default defineMcpTool({
  public: true,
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
