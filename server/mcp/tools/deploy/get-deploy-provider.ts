import { defineCachedFunction } from 'nitropack/runtime'
import { hash } from 'ohash'
import type { H3Event } from 'h3'
import { z } from 'zod'
import { matchRouteRules } from 'nuxt/server'
import { getAgentDocument } from '#agent-discovery'

const PATH_ALIASES: Record<string, string> = {
  '/deploy/aws': '/deploy/aws-amplify'
}

function trimTrailingSlashes(value: string): string {
  let end = value.length
  while (end > 1 && value.charCodeAt(end - 1) === 47) end--
  return end === value.length ? value : value.slice(0, end)
}

const inputSchema = z.object({
  path: z.string().max(200).describe('The path to the deploy provider (e.g., /deploy/vercel)'),
  sections: z.array(z.string()).optional().describe('Specific h2 section titles to return. If omitted, returns full content.')
})

const getResult = defineCachedFunction(async (event: H3Event, { path, sections }: z.output<typeof inputSchema>) => {
  const normalized = trimTrailingSlashes(path)
  const resolved = PATH_ALIASES[normalized.toLowerCase()] ?? normalized
  let document = await getAgentDocument(event, resolved, { sections })

  if (!document) {
    const redirect = matchRouteRules(resolved).redirect as { to?: string } | undefined
    if (redirect?.to?.startsWith('/deploy/')) {
      document = await getAgentDocument(event, redirect.to, { sections })
    }
  }

  if (!document || 'redirect' in document) {
    throw createError({
      statusCode: 404,
      message: `Deploy provider not found: ${path}. Use list-deploy-providers to list available providers.`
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
  description: `Retrieves detailed deployment instructions and setup guide for a specific hosting provider.

WHEN TO USE: Use this tool when you know EXACTLY which provider the user wants. Common scenarios:
- User asks for a specific provider: "How do I deploy to Vercel?" → /deploy/vercel
- User mentions a known platform: "Cloudflare deployment" → /deploy/cloudflare
- You found a relevant provider from list-deploy-providers and want full details

WHEN NOT TO USE: If the user is asking about options or comparing providers, use list-deploy-providers first.

EXAMPLES: "/deploy/vercel", "/deploy/cloudflare", "/deploy/netlify", "/deploy/aws-amplify", "/deploy/docker"`,
  inputSchema: inputSchema.meta({ examples: [
    { path: '/deploy/vercel' },
    { path: '/deploy/cloudflare', sections: ['Setup'] }
  ] }),
  annotations: {
    readOnlyHint: true,
    openWorldHint: false
  },
  handler: args => getResult(useEvent(), args)
})
