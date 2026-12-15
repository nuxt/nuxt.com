import { mountSuspended } from '@nuxt/test-utils/runtime'
import { describe, expect, it } from 'vitest'
import { tasks } from '#build/agent-evals'
import { metadata, results } from '../../public/agent-results.json'
import SceneEvals from '../../app/components/landing/agents/SceneEvals.vue'
import SceneTypecheck from '../../app/components/landing/agents/SceneTypecheck.vue'
import CostBudget from '../../app/components/landing/agents/CostBudget.vue'

const current = metadata.experiments.filter(e => e.tier === 1)

describe('/agents benchmarks', () => {
  it('distinguishes a successful typecheck from the previous time to failure', async () => {
    const wrapper = await mountSuspended(SceneTypecheck)
    const replay = wrapper.get('button')
    await replay.trigger('click')
    expect(replay.text()).toContain('Skip to result')
    await replay.trigger('click')
    expect(wrapper.text()).toContain('Passed in 0.62 s')
    expect(wrapper.text()).toContain('Failed (TS2589) in 53.63 s')
  })

  it('distinguishes the migration result and top score from the full suite', async () => {
    const wrapper = await mountSuspended(SceneEvals)
    const runs = current.map(e => results[e.name as keyof typeof results])
    const successes = runs.map(row => row.filter(run => run.result.firstRunSuccess))
    const migrated = successes.filter(row => row.some(run => run.evalPath === 'nuxt-018-nuxt5-migration')).length
    const dashboard = successes.filter(row => row.some(run => run.evalPath === 'nuxt-019-nuxt5-runtime-semantics')).length
    const best = Math.max(...successes.map(row => row.length))

    expect(wrapper.get('input[type="range"]').attributes('aria-valuetext')).toBe(`Prepare an app for Nuxt 5: ${migrated} of ${current.length} models passed`)
    expect(wrapper.get('header').text()).toContain(`${migrated} of ${current.length} models`)
    expect(wrapper.get('header').text()).toContain(dashboard === current.length ? `all ${dashboard}` : `${dashboard} of ${current.length}`)
    expect(wrapper.text()).toContain(`${best}/${tasks.length}`)
    expect(wrapper.text()).toContain(`${successes.flat().length} of ${runs.flat().length} first attempts passed`)
  })

  it('shows first attempts for the selected task across current models', async () => {
    const wrapper = await mountSuspended(SceneEvals)
    const slider = wrapper.get('input[type="range"]')
    const task = 'nuxt-020-fix-nuxt-module'
    const passed = current.filter(e => results[e.name as keyof typeof results]
      .find(run => run.evalPath === task)?.result.firstRunSuccess)

    const examples = wrapper.get('[aria-label="Explore example tasks"]').findAll('button')
    expect(examples).toHaveLength(3)
    const example = examples.find(button => button.text().includes('Fix a broken Nuxt module'))!
    await example.trigger('click')
    expect((slider.element as HTMLInputElement).value).toBe(String(tasks.indexOf(task)))
    expect(slider.attributes('aria-valuetext')).toBe(`Fix a broken Nuxt module: ${passed.length} of ${current.length} models passed`)
    const list = wrapper.get('[aria-label="First-try passes by model"]')
    const rows = list.findAll('li:not([aria-hidden])')
    for (const model of current) {
      const name = model.modelName.replace(/ \(high\)$/, '')
      const row = rows.find(item => item.text().startsWith(`${name}:`))!
      expect(row.text()).toContain(`${name}: ${passed.includes(model) ? 'Passed' : 'Missed'} “Fix a broken Nuxt module”`)
      expect(row.classes().includes('text-highlighted')).toBe(passed.includes(model))
    }

    await slider.setValue(String(tasks.indexOf('nuxt-019-nuxt5-runtime-semantics')))
    expect(example.attributes('aria-pressed')).toBe('false')
    expect(wrapper.get('button[aria-pressed="true"]').text()).toContain('Adapt a dashboard for Nuxt 5')
    expect(list.text()).toContain('Adapt a dashboard for Nuxt 5')
    expect(list.text()).not.toContain('Fix a broken Nuxt module')
  })

  it('charges for misses and uses unrounded list prices when changing budget', async () => {
    const wrapper = await mountSuspended(CostBudget)
    const model = current.find(e => e.avgCostUsd && e.passAt1 && e.passAt1 < 1)!
    const name = model.modelName.replace(/ \(high\)$/, '')
    const row = wrapper.findAll('label').find(label => label.text().includes(name))!

    await row.get('input').setValue()
    expect(wrapper.get('header').text()).toContain(`${name} averaged $${(model.avgCostUsd! / model.passAt1!).toFixed(3)} per solved task`)
    expect(wrapper.get('input[name="budget"]:checked').attributes('value')).toBe('200')
    for (const budget of [200, 50]) {
      if (budget !== 200) await wrapper.get(`input[name="budget"][value="${budget}"]`).setValue()
      const solves = Math.floor(budget * model.passAt1! / model.avgCostUsd!)
      expect(wrapper.get('h2').text()).toContain(`$${budget}`)
      expect(wrapper.get('[aria-live]').text()).toContain(`${name} at $${budget}: ${solves}`)
      expect(row.text()).toContain(solves.toLocaleString('en-US'))
    }
  })
})
