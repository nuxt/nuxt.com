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
    const releasePanel = handoff.registerChatHandoff('chat-a', 'user-1', () => panel)

    // The page mounts before the panel unmounts, and reads the panel's live state.
    expect(handoff.readChatHandoff('chat-a', 'user-1')?.busy).toBe(true)
    let page = state('continued on the page')
    const releasePage = handoff.registerChatHandoff('chat-a', 'user-1', () => page)

    panel = state('stale panel state')
    releasePanel()
    expect(handoff.readChatHandoff('chat-a', 'user-1')?.seed[0]?.id).toBe('continued on the page')

    // Once the page unmounts too, its last state stays readable for the panel.
    releasePage()
    page = state('changed after unmount')
    expect(handoff.readChatHandoff('chat-a', 'user-1')?.seed[0]?.id).toBe('continued on the page')
    expect(handoff.lastChatHandoffKey('user-1')).toBe('chat-a')
  })

  it('offers nothing for another chat or one without a conversation', () => {
    handoff.registerChatHandoff('chat-a', 'user-1', () => state('hello'))
    expect(handoff.readChatHandoff('chat-b', 'user-1')).toBeUndefined()

    handoff.registerChatHandoff('chat-b', 'user-1', () => ({ seed: [], cursor: null, events: [], busy: false }))
    expect(handoff.readChatHandoff('chat-b', 'user-1')).toBeUndefined()
    expect(handoff.lastChatHandoffKey('user-1')).toBeUndefined()
  })

  it('keeps a chat away from another account, including after sign-out', () => {
    const release = handoff.registerChatHandoff('chat-a', 'user-1', () => state('private'))
    release()
    expect(handoff.readChatHandoff('chat-a', null)).toBeUndefined()
    expect(handoff.readChatHandoff('chat-a', 'user-2')).toBeUndefined()
    expect(handoff.lastChatHandoffKey(null)).toBeUndefined()
  })

  it('forgets a deleted chat even when its page unmounts afterwards', () => {
    const releasePage = handoff.registerChatHandoff('chat-a', 'user-1', () => state('deleted'))
    handoff.clearChatHandoff('chat-a')
    releasePage()
    expect(handoff.readChatHandoff('chat-a', 'user-1')).toBeUndefined()
    expect(handoff.lastChatHandoffKey('user-1')).toBeUndefined()
  })
})
