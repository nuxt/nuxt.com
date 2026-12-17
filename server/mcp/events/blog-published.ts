import {
  blogPublishedInputSchema,
  blogPublishedPayloadSchema,
  buildBlogEventPayload,
  matchesBlogFilter,
  type BlogPostEventSource,
  type BlogPublishedPayload
} from '../../utils/mcp-events'

const blogPublished = defineMcpEvent({
  name: 'nuxt.blog.published',
  title: 'Nuxt Blog Post Published',
  description: 'Fires via webhook when a new blog post is published on nuxt.com/blog, with metadata and its raw Markdown URL.',
  group: 'blog',
  tags: ['nuxt', 'blog', 'announcements'],
  public: true,
  inputSchema: blogPublishedInputSchema,
  payloadSchema: blogPublishedPayloadSchema,
  authorize: () => true,
  match: (args, occurrence) => matchesBlogFilter(args, occurrence.data)
})

export default blogPublished

export async function emitNuxtBlogPublished(
  source: BlogPostEventSource,
  options?: { eventId?: string }
): Promise<{ eventId: string, data: BlogPublishedPayload }> {
  const data = buildBlogEventPayload(source)
  const eventId = options?.eventId ?? `nuxt-blog:${data.slug}`
  await blogPublished.emit({ eventId, timestamp: data.publishedAt, data })
  return { eventId, data }
}
