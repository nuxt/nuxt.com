import { describe, expect, it } from 'vitest'
import { flushPromises, type DOMWrapper } from '@vue/test-utils'
import { mountSuspended } from '@nuxt/test-utils/runtime'
import ChatContent from '../../layers/nuxi/app/components/chat/ChatContent.vue'
import AgentStreamText from '../../layers/nuxi/app/components/agent/AgentStreamText.vue'

describe('assistant message content', () => {
  it('copies the starter directory when provided and the repository otherwise', async () => {
    const templates = [
      { name: 'Docus', slug: 'docus', repo: 'nuxt-content/docus', source: 'gh:nuxt-content/docus/.starters/default' },
      { name: 'UI', slug: 'ui', repo: 'nuxt-ui-templates/starter' }
    ]
    const wrapper = await mountSuspended(ChatContent, {
      props: {
        streaming: false,
        message: { id: 'a1', role: 'assistant', parts: [
          { type: 'tool-show_template', toolCallId: 't1', state: 'output-available', input: {}, output: { templates } }
        ] }
      }
    })
    const buttons = wrapper.findAll('button').filter(button => button.text() === 'Init')
    await buttons[0]!.trigger('click')
    expect(await navigator.clipboard.readText()).toBe('npx nuxi init -t gh:nuxt-content/docus/.starters/default my-app')
    await buttons[1]!.trigger('click')
    expect(await navigator.clipboard.readText()).toBe('npx nuxi init -t gh:nuxt-ui-templates/starter my-app')
  })

  it('keeps the rendered answer when the reasoning part drops out as the turn settles', async () => {
    const text = 'Nuxt builds a **server** output by default.'
    const wrapper = await mountSuspended(ChatContent, {
      props: {
        streaming: true,
        message: { id: 'a1', role: 'assistant', parts: [
          { type: 'reasoning', text: 'Thinking', state: 'streaming' },
          { type: 'text', text, state: 'streaming' }
        ] }
      }
    })
    await flushPromises()
    const answer = wrapper.find('.nuxi-stream-text').element

    await wrapper.setProps({
      streaming: false,
      message: { id: 'a1', role: 'assistant', parts: [{ type: 'text', text, state: 'done' }] }
    })
    await flushPromises()

    // A remount renders an empty frame (resetting the scroll) and fades every word in again.
    expect(wrapper.find('.nuxi-stream-text').element).toBe(answer)
  })

  it('keeps words already on screen still while the markdown around them is rebuilt', async () => {
    const wait = async (ms: number) => {
      await new Promise(resolve => setTimeout(resolve, ms))
      await flushPromises()
    }
    const revealing = (words: DOMWrapper<Element>[]) => words.filter(word => word.element.getAnimations().length).map(word => word.text())
    const wrapper = await mountSuspended(AgentStreamText, { props: { value: 'Pick a host for the app\n', streaming: true, animate: true } })
    await wait(500)
    const shown = wrapper.findAll('.nuxi-stream-word').map(word => word.element)

    // `---` under the line turns the paragraph into a heading, so its words get new elements.
    await wrapper.setProps({ value: 'Pick a host for the app\n---\n\nThen deploy it.' })
    await wait(50)
    const words = wrapper.findAll('.nuxi-stream-word')
    expect(words.slice(0, shown.length).some(word => !shown.includes(word.element))).toBe(true)
    // A new element for a word already on screen must not fade in again; new words still do.
    expect(revealing(words.slice(0, shown.length))).toEqual([])
    expect(revealing(words.slice(shown.length))[0]).toBe('Then')
  })
})
