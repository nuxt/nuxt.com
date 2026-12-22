import { describe, expect, it } from 'vitest'
import { defineComponent, h } from 'vue'
import { flushPromises } from '@vue/test-utils'
import { createError, readBody } from 'h3'
import { mountSuspended, registerEndpoint } from '@nuxt/test-utils/runtime'
import { UApp } from '#components'
import AgentChatMessages from '../../layers/nuxi/app/components/agent/AgentChatMessages.vue'

const sampleChat = {
  status: 'ready',
  messages: [
    { id: 'u1', role: 'user', parts: [{ type: 'text', text: 'Why is this template broken?' }] },
    { id: 'a1', role: 'assistant', parts: [
      { type: 'tool-report_issue', toolCallId: 't1', state: 'output-available', input: {}, output: { title: 'Template fails', summary: 'Could not find why.' } },
      { type: 'text', text: 'Please use the card above.' }
    ] }
  ]
}

describe('report_issue feedback card', () => {
  it('attaches the conversation transcript when anonymous', async () => {
    const userState = useState<unknown>('user-session', () => null)
    userState.value = null

    const bodies: Record<string, unknown>[] = []
    registerEndpoint('/api/agent/feedback', {
      method: 'POST',
      handler: async (event) => {
        const body = await readBody(event)
        bodies.push(body)
        if (!body?.chatId) throw createError({ statusCode: 400 })
        return { url: 'https://linear.app/nuxt/issue/NUXT-1' }
      }
    })

    const wrapper = await mountSuspended(defineComponent(() => () => h(UApp, null, {
      default: () => h(AgentChatMessages, { chat: sampleChat as never, chatId: 'chat-123', getVote: () => null, showActions: false })
    })))

    await wrapper.findAll('button').find(button => button.text() === 'Report issue')!.trigger('click')
    await flushPromises()
    await new Promise(resolve => setTimeout(resolve, 100))

    expect(bodies).toEqual([{
      chatId: 'chat-123',
      title: 'Template fails',
      summary: 'Could not find why.',
      messages: [
        { role: 'user', text: 'Why is this template broken?' },
        { role: 'assistant', text: 'Please use the card above.' }
      ]
    }])
    expect(wrapper.text()).toContain('Feedback sent')
    expect(formatFeedbackClientContext('chat-123')).toBe('Feedback card "Template fails": submitted by the user.')
  })

  it('omits client transcript when signed in because the server reads from the DB', async () => {
    const userState = useState<unknown>('user-session', () => null)
    userState.value = { id: 'user-1', name: 'Tester', username: 'tester', avatar: '', role: 'user' }

    const bodies: Record<string, unknown>[] = []
    registerEndpoint('/api/agent/feedback', {
      method: 'POST',
      handler: async (event) => {
        const body = await readBody(event)
        bodies.push(body)
        return { url: 'https://linear.app/nuxt/issue/NUXT-2' }
      }
    })

    const wrapper = await mountSuspended(defineComponent(() => () => h(UApp, null, {
      default: () => h(AgentChatMessages, { chat: sampleChat as never, chatId: 'chat-456', getVote: () => null, showActions: false })
    })))

    await wrapper.findAll('button').find(button => button.text() === 'Report issue')!.trigger('click')
    await flushPromises()
    await new Promise(resolve => setTimeout(resolve, 100))

    expect(bodies).toEqual([{
      chatId: 'chat-456',
      title: 'Template fails',
      summary: 'Could not find why.'
    }])
    expect(wrapper.text()).toContain('Feedback sent')
    userState.value = null
  })

  it('shows a rate-limit message on 429', async () => {
    const userState = useState<unknown>('user-session', () => null)
    userState.value = null

    registerEndpoint('/api/agent/feedback', {
      method: 'POST',
      handler: () => {
        throw createError({ statusCode: 429, statusMessage: 'Too Many Requests' })
      }
    })

    const wrapper = await mountSuspended(defineComponent(() => () => h(UApp, null, {
      default: () => h(AgentChatMessages, { chat: sampleChat as never, chatId: 'chat-789', getVote: () => null, showActions: false })
    })))

    await wrapper.findAll('button').find(button => button.text() === 'Report issue')!.trigger('click')
    await flushPromises()
    await new Promise(resolve => setTimeout(resolve, 100))

    expect(wrapper.text()).toContain('Too many reports today, try again tomorrow.')
    expect(formatFeedbackClientContext('chat-789')).toContain('Feedback card "Template fails": submission failed (HTTP 429')
  })

  it('clamps oversized title and summary from existing tool outputs before submitting', async () => {
    const userState = useState<unknown>('user-session', () => null)
    userState.value = null

    const bodies: Record<string, unknown>[] = []
    registerEndpoint('/api/agent/feedback', {
      method: 'POST',
      handler: async (event) => {
        bodies.push(await readBody(event))
        return { url: 'https://linear.app/nuxt/issue/NUXT-3' }
      }
    })

    const oversizedChat = {
      status: 'ready',
      messages: [
        { id: 'a1', role: 'assistant', parts: [
          {
            type: 'tool-report_issue',
            toolCallId: 't1',
            state: 'output-available',
            input: {},
            output: { title: 't'.repeat(120), summary: 's'.repeat(2500) }
          }
        ] }
      ]
    }

    const wrapper = await mountSuspended(defineComponent(() => () => h(UApp, null, {
      default: () => h(AgentChatMessages, { chat: oversizedChat as never, chatId: 'chat-clamp', getVote: () => null, showActions: false })
    })))

    await wrapper.findAll('button').find(button => button.text() === 'Report issue')!.trigger('click')
    await flushPromises()
    await new Promise(resolve => setTimeout(resolve, 100))

    expect(bodies).toHaveLength(1)
    expect((bodies[0]!.title as string).length).toBe(80)
    expect((bodies[0]!.summary as string).length).toBe(2000)
  })
})
