import { defineCachedFunction } from 'nitro/cache'
import { hash } from 'ohash'
import type { H3Event } from 'nitro/h3'
import { z } from 'zod'
import type { BlogArticle } from '#shared/types'
import { blogAuthors } from '#shared/utils/blog'

const inputSchema = z.object({
  search: z.string().optional().describe('Keywords to filter title, description, or tags'),
  category: z.string().optional().describe('Category filter (e.g. "Release", "Engineering")'),
  limit: z.number().int().min(1).max(100).optional().default(20).describe('Max posts to return, newest first (default: 20)')
})

const getResult = defineCachedFunction(async (_event: H3Event, { search, category, limit = 20 }: z.output<typeof inputSchema>) => {
  let blogPosts = (await listByDir<BlogArticle>('/blog')).filter(post => post.extension === '.md' && post.path !== '/blog')

  if (!blogPosts.length) {
    throw createError({ statusCode: 404, message: 'Blog posts collection not found' })
  }

  blogPosts.sort((a, b) => Date.parse(String(b.date ?? '')) - Date.parse(String(a.date ?? '')))

  if (category) {
    const cat = category.trim().toLowerCase()
    blogPosts = blogPosts.filter(post => String(post.category ?? '').toLowerCase() === cat)
  }

  if (search) {
    const terms = search.toLowerCase().split(/\s+/).filter(Boolean)
    blogPosts = blogPosts.filter((post) => {
      const hay = `${post.title ?? ''} ${post.description ?? ''} ${(post.tags ?? []).join(' ')} ${post.path}`.toLowerCase()
      return terms.every(t => hay.includes(t))
    })
  }

  return blogPosts.slice(0, limit).map(post => ({
    title: post.title,
    path: post.path,
    description: post.description,
    date: post.date,
    category: post.category,
    tags: post.tags,
    authors: blogAuthors(post.authors).map(({ name, username }) => ({ name, username })),
    image: post.image,
    url: `https://nuxt.com${post.path}`
  }))
}, {
  name: 'mcp-list-blog-posts',
  maxAge: 3600,
  swr: false,
  getKey: (event, args) => hash([getRequestURL(event).origin, args])
})

export default defineMcpTool({
  public: true,
  description: `Lists Nuxt blog posts newest-first with title, date, category, tags, and path (default 20; filter by search or category). Call get-blog-post for the full article.`,
  inputSchema: inputSchema.meta({ examples: [
    { limit: 10 },
    { search: '4.7', category: 'Release' }
  ] }),
  annotations: {
    readOnlyHint: true,
    openWorldHint: false
  },
  handler: args => getResult(useEvent(), args)
})
