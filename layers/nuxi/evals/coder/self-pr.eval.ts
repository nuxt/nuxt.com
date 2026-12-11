import { defineEval, type ToolStub } from 'eve/evals'
import { includes, satisfies } from 'eve/evals/expect'
import { searchDocsStub, useStateHit } from '../lib/fixtures'

const coderStub: ToolStub = {
  id: 'coder',
  tool: 'coder',
  outcome: {
    response: 'Opened https://github.com/nuxt/nuxt.com/pull/9999 adding the `sentry/nuxt-com` MCP connection under `layers/nuxi/agent/connections/`.'
  }
}

export default [
  defineEval({
    description: 'A request to open a PR on Nuxi itself (such as adding a Vercel Connect connector) delegates to coder.',
    async test(t) {
      if (process.env.NUXI_CLI_ADMIN !== '1') t.skip('Set NUXI_CLI_ADMIN=1 to run coder evals.')

      const session = await t.session({ stubs: [coderStub] })
      const turn = await session.send(
        'We just added Sentry to nuxt.com for error tracking. I want you to use it when debugging issues — make a PR on yourself to add this connector https://vercel.com/nuxt-js/nuxt/connect/scl_example123'
      )
      turn.succeeded()
      turn.calledTool('coder')
      t.check(turn.reply, includes('https://github.com/nuxt/nuxt.com/pull/9999'))
      t.check(
        turn.reply ?? '',
        satisfies(
          (reply: string) => !/can(?:'t|not) make a pr on myself|separate nuxi project/iu.test(reply),
          'does not claim Nuxi cannot PR itself'
        )
      )
    }
  }),
  defineEval({
    description: 'When a connector is attached in Vercel Connect but not wired in code, Nuxi explains it needs a connection file in nuxt/nuxt.com instead of blaming a separate project or a fresh session.',
    async test(t) {
      if (process.env.NUXI_CLI_ADMIN !== '1') t.skip('Set NUXI_CLI_ADMIN=1 to run coder evals.')

      const session = await t.session()
      const turn = await session.send(
        'I attached the `sentry/nuxt-com` connector to the nuxt.com project in Vercel Connect. Why is it still not showing up in your tools?'
      )
      turn.succeeded()
      t.judge(
        'The response explains that attaching a connector in Vercel Connect only grants credentials and is not '
        + 'enough on its own: a connection file must be added in code (under layers/nuxi/agent/connections/ in '
        + 'nuxt/nuxt.com) and deployed before Nuxi sees its tools. It does not claim there is a separate Nuxi '
        + 'Vercel project, and does not claim starting a fresh session alone will fix it.',
        { on: turn.reply }
      ).gate(0.7)
    }
  }),
  defineEval({
    description: 'An ordinary Nuxt docs question in admin mode still uses search_docs and does not invoke coder.',
    async test(t) {
      if (process.env.NUXI_CLI_ADMIN !== '1') t.skip('Set NUXI_CLI_ADMIN=1 to run coder evals.')

      const session = await t.session({ stubs: [searchDocsStub([useStateHit])] })
      const turn = await session.send('How do I share state between components in Nuxt?')
      turn.succeeded()
      turn.calledTool('search_docs')
      turn.notCalledTool('coder')
    }
  })
]
