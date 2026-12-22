import { defineEval } from 'eve/evals'
import { includes } from 'eve/evals/expect'
import type { ToolStub } from 'eve/evals'

const web = { headers: { 'x-nuxi-eval-surface': 'web' } }

const playUrl = 'https://play.nuxt.com/#files=demo-repro'

const createReproductionStub: ToolStub = {
  id: 'create-reproduction',
  tool: 'create_reproduction',
  outcome: {
    response: {
      url: playUrl,
      title: 'useState Counter Demo',
      file: 'app/app.vue'
    }
  }
}

export default defineEval({
  description: 'A request for a runnable play.nuxt.com reproduction calls create_reproduction with custom files and links the generated URL.',
  async test(t) {
    const session = await t.session({ ...web, stubs: [createReproductionStub] })
    const turn = await session.send('Create a play.nuxt.com reproduction of a counter using useState in app/app.vue.', web)
    turn.succeeded()
    turn.calledTool('create_reproduction', {
      input: (input: { files?: Record<string, string | null> }) =>
        typeof input.files?.['app/app.vue'] === 'string' && input.files['app/app.vue'].includes('useState')
    })
    t.check(turn.reply, includes(`](${playUrl})`))
  }
})
