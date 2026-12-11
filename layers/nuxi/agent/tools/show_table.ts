import { defineDynamic, defineTool } from 'eve/tools'
import { resolveContext } from '../lib/identity/context.js'
import { MAX_TABLES, tableInput } from '../lib/slack/visuals.js'

// Slack shows the table under the reply (`lib/slack/reply.ts`), with sorting and pages. The web chat
// and Discord have no table component for it yet, so they never see it. `cli` is `pnpm nuxi` and `eve eval`.
export default defineDynamic((ctx) => {
  const surface = resolveContext(ctx.session.auth.current).surface
  if (surface !== 'slack' && surface !== 'cli') return null

  return defineTool({
    description: [
      'Show a table under your reply that Slack lets people sort, filter and page through.',
      'Use it for rows that share the same columns, about 5 or more, such as sites with their status, modules with their downloads, or pull requests with their state, when the rows come from a tool or the conversation.',
      'For fewer rows or a few facts about one thing, write them in the reply. Give numbers as numbers so their column sorts numerically.',
      `Call it before you write anything, at most ${MAX_TABLES} time, then write your reply: the table shows under it. The reply says what the table shows and names the rows that matter.`
    ].join(' '),
    inputSchema: tableInput,
    label: { start: ({ caption }) => `Building the table “${caption}”` },
    execute: () => ({ next: 'Now write your reply. The table shows under it, so name the rows that matter without repeating them all.' })
  })
})
