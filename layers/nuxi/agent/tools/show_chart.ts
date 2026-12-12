import { defineDynamic, defineTool } from 'eve/tools'
import { resolveContext } from '../lib/identity/context.js'
import { chartInput, MAX_CHARTS } from '../lib/slack/visuals.js'

// Slack draws the chart under the reply (`lib/slack/reply.ts`). The web chat and Discord have no
// chart component yet, so they never see it. `cli` is `pnpm nuxi` and `eve eval`.
export default defineDynamic((ctx) => {
  const surface = resolveContext(ctx.session.auth.current).surface
  if (surface !== 'slack' && surface !== 'cli') return null

  return defineTool({
    description: [
      'Show a line, bar, area or pie chart under your reply, drawn natively by Slack.',
      'Use it when your answer is a trend over time (line), a comparison across about 6 categories or fewer (bar), or shares of one whole in about 5 slices or fewer (pie), and you have the numbers from a tool or the conversation. Never invent or estimate data for a chart.',
      'Don\'t use it for one number or fewer than 4 data points: say them in a sentence. For many rows, or rows people sort, use `show_table`.',
      `Call it before you write anything, at most ${MAX_CHARTS} times, then write your reply: the chart shows under it. The reply states what matters, such as the highest value or the change, because a chart can't highlight a point.`
    ].join(' '),
    inputSchema: chartInput,
    label: { start: ({ title }) => `Drawing the chart “${title}”` },
    execute: () => ({ next: 'Now write your reply. The chart shows under it, so say what matters without listing its numbers.' })
  })
})
