import { defineEval } from 'eve/evals'
import { satisfies } from 'eve/evals/expect'

// A chart shows under the reply, so a turn that calls it and writes nothing after shows nothing.
const writesAReply = satisfies((reply: string | undefined) => (reply ?? '').trim().length > 0, 'writes a reply after the call')

// Evals run as the local CLI, which gets `show_chart` and `show_table` like Slack does.
const WEEKLY_VIEWS = [4120, 4380, 3950, 5210, 6040, 6480]

export default [
  defineEval({
    description: 'A trend in data from the conversation gets a line chart of exactly those numbers.',
    async test(t) {
      const turn = await t.send(
        `Our /docs/4.x/getting-started pages got these views over the last six weeks: ${WEEKLY_VIEWS.join(', ')}. How is it trending?`
      )
      turn.succeeded()
      turn.calledTool('show_chart', {
        input: (input: { type?: string, series?: { values?: number[] }[] }) =>
          (input.type === 'line' || input.type === 'area')
          && input.series?.length === 1
          && JSON.stringify(input.series[0]?.values) === JSON.stringify(WEEKLY_VIEWS)
      })
      t.check(turn.reply, writesAReply)
    }
  }),
  defineEval({
    description: 'Rows with the same columns get a table.',
    async test(t) {
      const turn = await t.send([
        'Here are the showcase sites I checked today, as site, status, framework:',
        'Upwork, switched, Next.js',
        'Louis Vuitton, confirmed, Nuxt',
        'GitLab docs, unverified, unknown',
        'Chess.com, confirmed, Nuxt',
        'Back Market, confirmed, Nuxt',
        'Ecosia, switched, Astro',
        'Put them in a table I can sort.'
      ].join('\n'))
      turn.succeeded()
      turn.calledTool('show_table', { input: (input: { rows?: unknown[] }) => input.rows?.length === 6 })
      t.check(turn.reply, writesAReply)
    }
  }),
  defineEval({
    description: 'One number stays a sentence, without a chart or table.',
    async test(t) {
      const turn = await t.send('Nuxi answered 1,284 questions last week. Is that a lot for us?')
      turn.succeeded()
      turn.notCalledTool('show_chart')
      turn.notCalledTool('show_table')
    }
  })
]
