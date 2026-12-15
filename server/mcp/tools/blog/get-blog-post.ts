import { defineCachedFunction } from 'nitropack/runtime'
import { hash } from 'ohash'
import type { H3Event } from 'h3'
import { z } from 'zod'
import { getAgentDocument } from '#agent-discovery'
import { suggestClosestPaths } from '../../../utils/mcp-sections'

const BLOG_ALIASES = new Map<string, string>([
  ['/blog/nuxt3', '/blog/v3'],
  ['/blog/nuxt-3', '/blog/v3'],
  ['/blog/nuxt4', '/blog/v4'],
  ['/blog/nuxt-4', '/blog/v4']
])

function normalizeBlogPath(raw: string): string {
  let value = raw.trim()
  if (value.endsWith('.md')) value = value.slice(0, -3)
  let end = value.length
  while (end > 1 && value.charCodeAt(end - 1) === 47) end--
  if (end !== value.length) value = value.slice(0, end)
  if (value && !value.startsWith('/')) value = `/blog/${value}`
  return BLOG_ALIASES.get(value.toLowerCase()) ?? value
}

const inputSchema = z.object({
  path: z.string().max(200).describe('Blog post path or slug (e.g. "/blog/v4" or "v4")')
})

const getResult = defineCachedFunction(async (event: H3Event, { path }: z.output<typeof inputSchema>) => {
  const resolved = normalizeBlogPath(path)
  const document = resolved.startsWith('/blog/') && !resolved.includes('..')
    ? await getAgentDocument(event, resolved)
    : null

  if (!document || 'redirect' in document) {
    let suggestion = ''
    if (typeof listInstancePages === 'function') {
      const posts = await listInstancePages('site', { dir: '/blog' }).catch(() => [])
      const closest = suggestClosestPaths(resolved, posts, 3)
      if (closest.length) suggestion = ` Closest posts: ${closest.join(', ')}.`
    }
    throw createError({
      statusCode: 404,
      message: `Blog post not found: ${path}. Use list-blog-posts to find available posts.${suggestion}`
    })
  }

  return document.markdown
}, {
  name: 'mcp-get-blog-post',
  maxAge: 3600,
  swr: false,
  getKey: (event, args) => hash([getRequestURL(event).origin, args])
})

export default defineMcpTool({
  description: `Retrieves the full content of one Nuxt blog post by path or slug (e.g. "/blog/v4", "/blog/v3", "/blog/nuxt-on-the-edge"). Use list-blog-posts when you don't know the exact path.`,
  inputSchema: inputSchema.meta({ examples: [
    { path: '/blog/v4' },
    { path: '/blog/nuxt-on-the-edge' }
  ] }),
  annotations: {
    readOnlyHint: true,
    openWorldHint: false
  },
  handler: args => getResult(useEvent(), args)
})
