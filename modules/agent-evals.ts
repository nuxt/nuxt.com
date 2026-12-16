import { addTemplate, defineNuxtModule } from 'nuxt/kit'
import { metadata, results } from '../public/agent-results.json'

// Both charts on /agents use the same snapshot as /evals, without sending the
// full run history to the browser. Align the columns by task, not export order.
export default defineNuxtModule({
  meta: { name: 'agent-evals' },
  setup() {
    const current = metadata.experiments.filter(e => e.tier === 1).map(e => ({
      model: e.modelName.replace(/ \(high\)$/, ''),
      row: results[e.name as keyof typeof results]
    }))
    const tasks = [...new Set(current.flatMap(({ row }) => row.map(e => e.evalPath)))].sort()
    const models = current.map(({ model, row }) => {
      const passed = new Set(row.filter(e => e.result.firstRunSuccess).map(e => e.evalPath))
      // Use the mean list cost of each task, including misses, for one pass
      // through the suite. Don't extrapolate a budget from partial pricing.
      const prices = row.map(e => e.costUsd).filter(price => price != null)
      const cost = prices.reduce((sum, price) => sum + price, 0)
      return {
        model,
        runs: tasks.map(task => passed.has(task) ? '1' : '0').join(''),
        solved: passed.size,
        per: prices.length === tasks.length && passed.size ? cost / passed.size : null
      }
    }).sort((a, b) => b.solved - a.solved || (a.per ?? Infinity) - (b.per ?? Infinity))

    addTemplate({
      filename: 'agent-evals.ts',
      write: true,
      getContents: () => `export const tasks = ${JSON.stringify(tasks)}\nexport const models = ${JSON.stringify(models)}`
    })
  }
})
