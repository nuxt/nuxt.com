import { defineEval } from 'eve/evals'
import { satisfies } from 'eve/evals/expect'
import { docsHit, searchDocsStub } from '../lib/fixtures'

// Only the web chat asks for follow-ups, so these sessions present as a nuxt.com visitor
// (see `localDevWithStubs` in `agent/channels/eve.ts`).
const web = { headers: { 'x-nuxi-eval-surface': 'web' } }

const refreshHit = docsHit(
  '/docs/4.x/api/composables/use-fetch',
  'return-values',
  'useFetch › Return Values',
  '`refresh`/`execute`: a function to refetch the data returned by the handler. Call `await refresh()` after a form submit to load fresh data.'
)

/** The suggestions from the `:follow-ups{…}` line an answer ends with, or `undefined` when it has none. */
function followUps(reply: string | undefined) {
  const line = reply?.trim().split('\n').at(-1)
  if (!line?.startsWith(':follow-ups{')) return undefined
  return [...line.matchAll(/(?:first|second)="((?:[^"\\]|\\.)*)"/g)].map(match => match[1]!)
}

export default [
  defineEval({
    description: 'A web answer ends with one or two short, plain follow-ups in the user\'s voice.',
    async test(t) {
      const session = await t.session({ ...web, stubs: [searchDocsStub([refreshHit])] })
      const turn = await session.send('How do I refresh useFetch data after a form submit?', web)
      turn.succeeded()
      const suggestions = followUps(turn.reply)
      t.check(suggestions?.length ?? 0, satisfies((count: number) => count >= 1 && count <= 2, 'one or two follow-ups'))
      t.check(suggestions ?? [], satisfies((items: string[]) => items.every(item => item.length < 70 && !/\*\*|`|(?:^|\s)\*\S/u.test(item)), 'under 70 characters, no Markdown'))
      t.judge(
        'Each suggestion is a specific next message the user would type, in their own voice, naming an API or '
        + 'option such as useFetch, refresh or a key, and it does not repeat what the answer already covered.',
        { on: `Answer:\n${turn.reply ?? ''}\n\nSuggestions:\n${(suggestions ?? []).join('\n')}` }
      ).gate(0.7)
    }
  }),
  defineEval({
    description: 'A thank-you gets no follow-ups.',
    async test(t) {
      const session = await t.session({ ...web, stubs: [searchDocsStub([refreshHit])] })
      ;(await session.send('How do I refresh useFetch data after a form submit?', web)).succeeded()
      const turn = await session.send('Thanks, that worked!', web)
      turn.succeeded()
      t.check(turn.reply ?? '', satisfies((reply: string) => !reply.includes(':follow-ups{'), 'no follow-ups anywhere in the reply'))
    }
  })
]
