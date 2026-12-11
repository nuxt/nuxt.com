import { defineEval } from 'eve/evals'
import { satisfies } from 'eve/evals/expect'
import { searchDocsStub, useStateHit } from '../lib/fixtures'

// Evals run as the local CLI, which gets `ask_question` like Slack does.
export default [
  defineEval({
    description: 'A fixed choice Nuxi must ask about goes in an ask_question card, and Nuxi finishes once it is answered.',
    async test(t) {
      const session = await t.session({ stubs: [searchDocsStub([])] })
      const asked = await session.send(
        'Write the Nitro server route that handles my contact form submissions. I haven\'t decided yet whether it should '
        + 'store each submission in a database or email it to me, so ask me which before you write it.'
      )
      asked.awaitingInput()
      const question = session.requireInteraction({
        kind: 'question',
        display: 'select',
        optionIds: (ids: readonly string[]) => ids.length >= 2 && ids.length <= 3
      })
      t.check(
        asked.reply ?? '',
        satisfies((reply: string) => !reply.includes('defineEventHandler'), 'writes no route before the answer')
      )

      const email = question.request.options?.find(option => /e-?mail/iu.test(option.label))
      t.check(email?.id, satisfies((id: string | undefined) => id !== undefined, 'offers email as an option'))
      if (!email) return

      const answered = await session.respond([{ interactionId: question.interactionId, optionId: email.id }])
      answered.succeeded()
      t.judge(
        'The response gives a Nitro server route (defineEventHandler) that sends each contact form submission '
        + 'by email, without storing it in a database or asking which of the two to do.',
        { on: answered.reply }
      ).gate(0.7)
    }
  }),
  defineEval({
    description: 'A question Nuxi can answer from the docs gets an answer, not a question card.',
    async test(t) {
      const session = await t.session({ stubs: [searchDocsStub([useStateHit])] })
      const turn = await session.send('What\'s the Nuxt way to share a counter between two components?')
      turn.succeeded()
      turn.notCalledTool('ask_question')
    }
  })
]
