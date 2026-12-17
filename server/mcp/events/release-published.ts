import { createMcpEventLog, type McpEventOccurrence } from '@nuxtjs/mcp-toolkit/server'
import {
  buildReleaseEventPayload,
  createMcpEventLogStorage,
  matchesReleaseFilter,
  releasePublishedInputSchema,
  releasePublishedPayloadSchema,
  type GitHubReleaseEventSource,
  type ReleasePublishedPayload
} from '../../utils/mcp-events'

export const releaseEventLog = createMcpEventLog<ReleasePublishedPayload>({
  storage: createMcpEventLogStorage(),
  prefix: 'log:nuxt.release.published',
  // Each release body can be up to 16 KB, so cap the single-key log at 50 entries.
  maxEntries: 50
})

const releasePublished = defineMcpEvent({
  name: 'nuxt.release.published',
  title: 'Nuxt Release Published',
  description: 'Fires when a Nuxt core or official module GitHub release is published, including release notes and upgrade guide links.',
  group: 'releases',
  tags: ['nuxt', 'releases', 'changelog'],
  public: true,
  pollIntervalMs: 60_000,
  inputSchema: releasePublishedInputSchema,
  payloadSchema: releasePublishedPayloadSchema,
  authorize: () => true,
  check: (args, position) => releaseEventLog.poll(position, occurrence => matchesReleaseFilter(args, occurrence.data)),
  match: (args, occurrence) => matchesReleaseFilter(args, occurrence.data)
})

export default releasePublished

export async function emitNuxtReleasePublished(
  source: GitHubReleaseEventSource,
  options?: { eventId?: string }
): Promise<{ eventId: string, data: ReleasePublishedPayload }> {
  const data = buildReleaseEventPayload(source)
  const eventId = options?.eventId ?? `nuxt-release:${data.repo}:${data.tag}`
  const occurrence: McpEventOccurrence<ReleasePublishedPayload> = { eventId, timestamp: data.publishedAt, data }
  let recorded: McpEventOccurrence<ReleasePublishedPayload> = occurrence
  try {
    recorded = await releaseEventLog.append(occurrence)
  } catch (error) {
    console.error(`[mcp-events] failed to append ${eventId} to poll log:`, error)
  }
  await releasePublished.emit(recorded)
  return { eventId, data }
}
