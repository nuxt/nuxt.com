import { mountSuspended } from '@nuxt/test-utils/runtime'
import { describe, expect, it } from 'vitest'
import { tasks } from '#build/agent-evals'
import { metadata, results } from '../../public/agent-results.json'
import SceneEvals from '../../app/components/agents/SceneEvals.vue'
import CostBudget from '../../app/components/agents/CostBudget.vue'

const current = metadata.experiments.filter(e => e.tier === 1)

describe('/agents benchmarks', () => {
  it('shows first attempts for the selected task across current models', async () => {
    const wrapper = await mountSuspended(SceneEvals)
    const slider = wrapper.get('input[type="range"]')
    const task = 'nuxt-020-fix-nuxt-module'
    const passed = current.filter(e => results[e.name as keyof typeof results]
      .find(run => run.evalPath === task)?.result.firstRunSuccess)

    const example = wrapper.findAll('button').find(button => button.text().includes('Fix a broken Nuxt module'))!
    await example.trigger('click')
    expect((slider.element as HTMLInputElement).value).toBe(String(tasks.indexOf(task)))
    expect(slider.attributes('aria-valuetext')).toBe(`Fix a broken Nuxt module: ${passed.length} of ${current.length} models passed`)
    const list = wrapper.get('[aria-label="First-try passes by model"]')
    for (const model of current) {
      const name = model.modelName.replace(/ \(high\)$/, '')
      expect(list.text()).toContain(`${name}: ${passed.includes(model) ? 'Passed' : 'Missed'} “Fix a broken Nuxt module”`)
    }

    await slider.setValue(String(tasks.indexOf('nuxt-016-hydration-mismatch')))
    expect(example.attributes('aria-pressed')).toBe('false')
    expect(wrapper.get('button[aria-pressed="true"]').text()).toContain('Show when a page loaded')
    expect(list.text()).toContain('Show when a page loaded')
    expect(list.text()).not.toContain('Fix a broken Nuxt module')
  })

  it('charges for misses and uses unrounded list prices when changing budget', async () => {
    const wrapper = await mountSuspended(CostBudget)
    const model = current.find(e => e.avgCostUsd && e.passAt1 && e.passAt1 < 1)!
    const name = model.modelName.replace(/ \(high\)$/, '')
    const row = wrapper.findAll('label').find(label => label.text().includes(name))!

    await row.get('input').setValue()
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
