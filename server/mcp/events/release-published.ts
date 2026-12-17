import {
  buildReleaseEventPayload,
  matchesReleaseFilter,
  releasePublishedInputSchema,
  releasePublishedPayloadSchema,
  type GitHubReleaseEventSource,
  type ReleasePublishedPayload
} from '../../utils/mcp-events'

const releasePublished = defineMcpEvent({
  name: 'nuxt.release.published',
  title: 'Nuxt Release Published',
  description: 'Fires via webhook when a Nuxt core or official module GitHub release is published, including release notes and upgrade guide links.',
  group: 'releases',
  tags: ['nuxt', 'releases', 'changelog'],
  public: true,
  inputSchema: releasePublishedInputSchema,
  payloadSchema: releasePublishedPayloadSchema,
  authorize: () => true,
  match: (args, occurrence) => matchesReleaseFilter(args, occurrence.data)
})

export default releasePublished

export async function emitNuxtReleasePublished(
  source: GitHubReleaseEventSource,
  options?: { eventId?: string }
): Promise<{ eventId: string, data: ReleasePublishedPayload }> {
  const data = buildReleaseEventPayload(source)
  const eventId = options?.eventId ?? `nuxt-release:${data.repo}:${data.tag}`
  await releasePublished.emit({ eventId, timestamp: data.publishedAt, data })
  return { eventId, data }
}
