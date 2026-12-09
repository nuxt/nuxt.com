import type { UIMessage } from 'ai'
import { beforeEach, describe, expect, it, vi } from 'vitest'
import type { ChatHandoff } from '../../layers/nuxi/app/composables/eve/handoff'

let handoff: typeof import('../../layers/nuxi/app/composables/eve/handoff')

beforeEach(async () => {
  vi.resetModules()
  handoff = await import('../../layers/nuxi/app/composables/eve/handoff')
})

function state(text: string, busy = false): ChatHandoff {
  const message: UIMessage = { id: text, role: 'user', parts: [{ type: 'text', text }] }
  return { seed: [message], cursor: null, events: [], busy }
}

describe('chat handoff', () => {
  it('keeps the chat that mounted last when the previous one unmounts after it', () => {
    let panel = state('from the panel', true)
    const releasePanel = handoff.registerChatHandoff('chat-a', () => panel)

    // The page mounts before the panel unmounts, and reads the panel's live state.
    expect(handoff.readChatHandoff('chat-a')?.busy).toBe(true)
    let page = state('continued on the page')
    const releasePage = handoff.registerChatHandoff('chat-a', () => page)

    panel = state('stale panel state')
    releasePanel()
    expect(handoff.readChatHandoff('chat-a')?.seed[0]?.id).toBe('continued on the page')

    // Once the page unmounts too, its last state stays readable for the panel.
    releasePage()
    page = state('changed after unmount')
    expect(handoff.readChatHandoff('chat-a')?.seed[0]?.id).toBe('continued on the page')
    expect(handoff.lastChatHandoffKey()).toBe('chat-a')
  })

  it('offers nothing for another chat or one without a conversation', () => {
    handoff.registerChatHandoff('chat-a', () => state('hello'))
    expect(handoff.readChatHandoff('chat-b')).toBeUndefined()

    handoff.registerChatHandoff('chat-b', () => ({ seed: [], cursor: null, events: [], busy: false }))
    expect(handoff.readChatHandoff('chat-b')).toBeUndefined()
    expect(handoff.lastChatHandoffKey()).toBeUndefined()
  })
})
