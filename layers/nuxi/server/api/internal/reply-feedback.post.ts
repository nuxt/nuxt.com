import { useLogger } from 'evlog'
import { defineHandler, readValidatedBody } from 'nuxt/server'
import { z } from 'zod'

/**
 * 👍 / 👎 on a Nuxi reply in Slack, from `onInteraction` in `agent/channels/slack.ts`. Web chat votes
 * live in the `votes` table with their chat; Slack threads have no chat row, so these go to PostHog
 * as `Nuxi Reply Rated`, where the PostHog MCP can read them next to the rest of Nuxi's analytics.
 */
export default defineHandler(async (event) => {
  requireInternalRequest(event)

  const { rating, teamId, userId, channelId, messageTs } = await readValidatedBody(event, z.object({
    rating: z.enum(['up', 'down']),
    teamId: z.string().min(1),
    userId: z.string().min(1),
    channelId: z.string().min(1),
    messageTs: z.string().min(1)
  }).parse)

  const posthog = usePostHog()
  posthog?.capture({
    distinctId: `slack:${teamId}:${userId}`,
    event: 'Nuxi Reply Rated',
    properties: { rating, surface: 'slack', channel_id: channelId, message_ts: messageTs }
  })
  // The function can freeze once it responds, so send the event now.
  await posthog?.flush()
  useLogger(event).set({ replyFeedback: { rating, surface: 'slack' } })
  return { ok: true }
})
