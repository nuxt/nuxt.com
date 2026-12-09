import type { ClientSessionState, SessionStreamEvent } from 'eve/client'
import type { UIMessage } from 'ai'

/** Everything a chat needs to show the same conversation, live session included, in another component. */
export interface ChatHandoff {
  seed: UIMessage[]
  cursor: ChatSessionCursor | null
  events: readonly SessionStreamEvent[]
  session?: ClientSessionState
  busy: boolean
}

/**
 * The docs panel and the chat page each mount their own Eve client, and only one of them
 * is on screen. The chat that mounted last registers here, so the other picks up its
 * conversation (and an in-flight turn) instead of starting over. Client-only, in memory.
 */
let current: { key: string, owner: symbol, read: () => ChatHandoff } | null = null

export function registerChatHandoff(key: string, read: () => ChatHandoff) {
  const owner = Symbol(key)
  current = { key, owner, read }
  return () => {
    // Freeze the last state so a component mounting later can still read it.
    if (current?.owner !== owner) return
    const snapshot = read()
    current = { key, owner, read: () => snapshot }
  }
}

export function readChatHandoff(key: string): ChatHandoff | undefined {
  if (current?.key !== key) return
  const handoff = current.read()
  return handoff.seed.length || handoff.events.length ? handoff : undefined
}

/** The chat the user was last on, if it has a conversation to continue. */
export function lastChatHandoffKey(): string | undefined {
  return current && readChatHandoff(current.key) ? current.key : undefined
}
