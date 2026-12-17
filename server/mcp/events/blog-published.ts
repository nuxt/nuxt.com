import { createMcpEventLog } from '@nuxtjs/mcp-toolkit/server'
import {
  blogPublishedInputSchema,
  blogPublishedPayloadSchema,
  buildBlogEventPayload,
  createMcpEventLogStorage,
  matchesBlogFilter,
  type BlogPostEventSource,
  type BlogPublishedPayload
} from '../../utils/mcp-events'

export const blogEventLog = createMcpEventLog<BlogPublishedPayload>({
  storage: createMcpEventLogStorage(),
  prefix: 'log:nuxt.blog.published',
  maxEntries: 100
})

const blogPublished = defineMcpEvent({
  name: 'nuxt.blog.published',
  title: 'Nuxt Blog Post Published',
  description: 'Fires when a new blog post is published on nuxt.com/blog, with metadata and its raw Markdown URL.',
  group: 'blog',
  tags: ['nuxt', 'blog', 'announcements'],
  public: true,
  pollIntervalMs: 60_000,
  inputSchema: blogPublishedInputSchema,
  payloadSchema: blogPublishedPayloadSchema,
  authorize: () => true,
  check: (args, position) => blogEventLog.poll(position, occurrence => matchesBlogFilter(args, occurrence.data)),
  match: (args, occurrence) => matchesBlogFilter(args, occurrence.data)
})

export default blogPublished

export async function emitNuxtBlogPublished(
  source: BlogPostEventSource,
  options?: { eventId?: string }
): Promise<{ eventId: string, data: BlogPublishedPayload }> {
  const data = buildBlogEventPayload(source)
  const eventId = options?.eventId ?? `nuxt-blog:${data.slug}`
  const recorded = await blogEventLog.append({ eventId, timestamp: data.publishedAt, data })
  await blogPublished.emit(recorded)
  return { eventId, data }
}
