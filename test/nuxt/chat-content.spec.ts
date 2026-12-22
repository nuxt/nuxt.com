import { describe, expect, it } from 'vitest'
import { flushPromises, type DOMWrapper } from '@vue/test-utils'
import { mountSuspended } from '@nuxt/test-utils/runtime'
import ChatContent from '../../layers/nuxi/app/components/chat/ChatContent.vue'
import ChatToolCall from '../../layers/nuxi/app/components/chat/ChatToolCall.vue'
import AgentStreamText from '../../layers/nuxi/app/components/agent/AgentStreamText.vue'

describe('assistant message content', () => {
  it('copies the create nuxt command using starter template, subdirectory source, or repo fallback', async () => {
    const templates = [
      { name: 'Docus', slug: 'docus', repo: 'nuxt-content/docus', source: 'gh:nuxt-content/docus/.starters/default' },
      { name: 'Content', slug: 'content', kind: 'starter', template: 'content', repo: 'nuxt/starter' },
      { name: 'Docs', slug: 'nuxt-ui-docs', repo: 'nuxt-ui-templates/docs' }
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
    expect(await navigator.clipboard.readText()).toBe('pnpm create nuxt@latest my-docus -t gh:nuxt-content/docus/.starters/default')
    await buttons[1]!.trigger('click')
    expect(await navigator.clipboard.readText()).toBe('pnpm create nuxt@latest my-nuxt-app -t content')
    await buttons[2]!.trigger('click')
    expect(await navigator.clipboard.readText()).toBe('pnpm create nuxt@latest my-docs -t gh:nuxt-ui-templates/docs')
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

  it('renders a PlaygroundCard for create_reproduction and nuxt-mcp__create-reproduction', async () => {
    const localWrapper = await mountSuspended(ChatToolCall, {
      props: {
        part: {
          type: 'tool-create_reproduction',
          toolCallId: 'call_play_1',
          state: 'output-available',
          input: { title: 'Nuxt Fonts with Geist Mono', files: { 'app/app.vue': '<template />' }, nuxt: 5 },
          output: { url: 'https://play.nuxt.com/#files=demo', title: 'Nuxt Fonts with Geist Mono', file: 'app/app.vue', nuxt: 5 }
        } as never
      }
    })
    expect(localWrapper.text()).toContain('Nuxt Fonts with Geist Mono')
    expect(localWrapper.text()).toContain('app/app.vue · Nuxt 5 · play.nuxt.com')
    expect(localWrapper.find('a[href="https://play.nuxt.com/#files=demo"]').exists()).toBe(true)

    const mcpWrapper = await mountSuspended(ChatToolCall, {
      props: {
        part: {
          type: 'dynamic-tool',
          toolName: 'nuxt-mcp__create-reproduction',
          toolCallId: 'call_play_2',
          state: 'output-available',
          input: { files: { 'app/pages/about.vue': '<template />' }, preview: '/about' },
          output: { content: [{ type: 'text', text: JSON.stringify({ url: 'https://play.nuxt.com/#files=mcp' }) }] }
        } as never
      }
    })
    expect(mcpWrapper.text()).toContain('Nuxt Playground')
    expect(mcpWrapper.text()).toContain('app/pages/about.vue · /about · play.nuxt.com')
    expect(mcpWrapper.find('a[href="https://play.nuxt.com/#files=mcp"]').exists()).toBe(true)
  })
})
