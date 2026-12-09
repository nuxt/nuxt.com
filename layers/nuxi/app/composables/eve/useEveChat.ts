import type { UseEveAgentSnapshot, UseEveAgentStatus } from 'eve/vue'
import { activeTurn } from 'eve/events'
import { useEveAgent } from 'eve/vue'
import type { UIMessage } from 'ai'
import { toEveUserContent } from '../../../shared/utils/paste-attachment'
import { eveMessagesToUIMessages } from './adapter'
import { readChatHandoff, registerChatHandoff } from './handoff'
import type { AgentChatHandle, AgentChatStatus } from './types'

export interface UseEveChatOptions {
  initialMessages?: MaybeRefOrGetter<UIMessage[] | undefined>
  /** Read once at store creation — must be resolved before calling this composable. */
  sessionCursor?: ChatSessionCursor | null
  headers?: () => Record<string, string>
  /** Resolved before every turn — ephemeral, never persisted to session history. */
  clientContext?: () => string | undefined
  onFinish?: (result: EveChatFinish) => void | Promise<void>
  /** Continues the conversation the docs panel or chat page left for this chat and account, and leaves this one for the other. */
  handoff?: { key: string, account: string | null }
}

export interface EveChatFinish {
  messages: UIMessage[]
  session?: ChatSessionCursor
}

function toChatStatus(status: UseEveAgentStatus, error: Error | undefined): AgentChatStatus {
  // `resuming` only follows a turn handed over mid-answer, so it shows as the answer it
  // continues. As `submitted` it would swap the thinking indicator for the reply once the
  // stream caught up, which cancels the view transition that brought the chat here.
  if (status === 'resuming' || status === 'busy') return 'streaming'
  return error ? 'error' : 'ready'
}

async function sendUserParts(
  agent: ReturnType<typeof useEveAgent>,
  parts: UIMessage['parts']
) {
  const content = toEveUserContent(parts)
  if (content) await agent.send(content)
}

export function useEveChat(options: UseEveChatOptions): AgentChatHandle & {
  send: (input: string | { parts: UIMessage['parts'] }) => Promise<void>
  hasAgentMessage: (role: UIMessage['role']) => boolean
  /** Whether this chat continues another component's live conversation. */
  handedOff: boolean
} {
  // Taken over from the panel or page: show its seed and events as they were, and
  // keep following a turn that is still running instead of sending it again.
  const handoff = options.handoff ? readChatHandoff(options.handoff.key, options.handoff.account) : undefined
  const cursor = handoff ? handoff.cursor : options.sessionCursor
  let finishedSinceHandoff = false

  function finish(messages: UseEveAgentSnapshot['messages'], session: UseEveAgentSnapshot['session']) {
    void options.onFinish?.({
      messages: eveMessagesToUIMessages(messages.filter(isLive), session?.sessionId),
      session: session && { sessionId: session.sessionId, streamIndex: session.streamIndex }
    })
  }

  const agent = useEveAgent({
    // `initialSession` attaches to an existing Eve session, so it is only set
    // once a cursor has been persisted. A fresh chat leaves it undefined so Eve
    // creates the session and reports its id back through `onFinish`.
    initialSession: handoff ? handoff.session : options.sessionCursor ?? undefined,
    initialEvents: handoff?.events,
    resume: Boolean(handoff?.busy && handoff.session),
    headers: options.headers,
    // Page context belongs to the turn it was sent with, not to the thread —
    // `clientContext` reaches the model for that call only and never lands in
    // durable history, so a stale path can't leak into a later answer.
    prepareSend: (input) => {
      const clientContext = options.clientContext?.()
      return clientContext ? { ...input, clientContext } : input
    },
    onFinish: (snapshot) => {
      finishedSinceHandoff = true
      finish(snapshot.messages, snapshot.session)
    }
  })

  // A turn that settled between the handoff and the resume arrives as history, which
  // fires no `onFinish`: save it once the resume catches up.
  if (handoff?.busy) {
    watch(agent.status, (status) => {
      if (status !== 'idle' || finishedSinceHandoff) return
      finishedSinceHandoff = true
      finish(agent.messages.value, agent.session.value)
    })
  }

  // A saved cursor alone doesn't move where the stream opens, so the first send
  // replays the session from line 0 and its earlier turns, which the seed
  // already holds, would render twice. Hide every turn seen before the cursor.
  const replayedTurnIds = computed(() => {
    const ids = new Set<string>()
    if (!cursor) return ids
    for (const event of agent.events.value) {
      if (event.meta.position.line >= cursor.streamIndex) break
      const turnId = event.scope?.turnId ?? (event.data as { turnId?: unknown } | undefined)?.turnId
      if (typeof turnId === 'string') ids.add(turnId)
    }
    return ids
  })

  function isLive(message: { metadata?: { turnId?: string } }) {
    const turnId = message.metadata?.turnId
    return !turnId || !replayedTurnIds.value.has(turnId)
  }

  const liveMessages = computed(() =>
    eveMessagesToUIMessages(agent.messages.value.filter(isLive), agent.session.value?.sessionId)
  )

  const seedMessages = computed(() => handoff ? handoff.seed : toValue(options.initialMessages) ?? [])

  if (options.handoff && import.meta.client) {
    onScopeDispose(registerChatHandoff(options.handoff.key, options.handoff.account, () => {
      // Drop a partly received line: the next client reads it again from the stream.
      const events = agent.events.value
      let end = events.length
      while (end > 0 && events[end - 1]!.meta.endOfLine === false) end--
      return {
        seed: seedMessages.value,
        cursor: cursor ?? null,
        events: events.slice(0, end),
        session: agent.session.value,
        busy: agent.status.value !== 'idle' || Boolean(activeTurn(agent.view.value))
      }
    }))
  }

  const messages = computed(() => {
    const live = liveMessages.value
    if (!live.length) return seedMessages.value

    // Persisted history and the live projection are disjoint by construction;
    // the id filter only guards against a mid-visit refetch racing a sync.
    const liveIds = new Set(live.map(message => message.id))
    return [...seedMessages.value.filter(message => !liveIds.has(message.id)), ...live]
  })

  async function send(input: string | { parts: UIMessage['parts'] }) {
    const parts = typeof input === 'string'
      ? [{ type: 'text' as const, text: input }]
      : input.parts

    await sendUserParts(agent, parts)
  }

  async function regenerate() {
    if (agent.status.value !== 'idle') return
    // On a freshly mounted chat the live projection is empty — fall back to the seed.
    const isPrompt = (m: UIMessage) => m.role === 'user' && m.parts.length > 0
    const message = liveMessages.value.findLast(isPrompt) ?? seedMessages.value.findLast(isPrompt)
    if (!message) return
    await sendUserParts(agent, message.parts)
  }

  function stop() {
    if (agent.status.value !== 'busy' && !activeTurn(agent.view.value)) return

    // `cancel()` durably cancels the server-side turn and keeps the stream
    // attached until it settles — no separate client abort needed. Before the
    // turn has started it waits for the pending send's turn and cancels that.
    void agent.cancel().catch(() => {})
  }

  function hasAgentMessage(role: UIMessage['role']) {
    return liveMessages.value.some(message => message.role === role)
  }

  return {
    send,
    hasAgentMessage,
    handedOff: Boolean(handoff),
    get messages() {
      return messages.value
    },
    get status() {
      return toChatStatus(agent.status.value, agent.error.value)
    },
    get error() {
      return agent.error.value
    },
    stop,
    regenerate
  }
}
