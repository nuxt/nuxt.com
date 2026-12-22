import type { UIMessage } from 'ai'

const navigationChatKey = 'nuxi-navigation-chat-id'

export function setNavigationChatId(chatId: string) {
  if (!import.meta.client) return
  sessionStorage.setItem(navigationChatKey, chatId)
}

export function readNavigationChatId() {
  if (!import.meta.client) return ''
  return sessionStorage.getItem(navigationChatKey) ?? ''
}

export function clearNavigationChatId() {
  if (!import.meta.client) return
  sessionStorage.removeItem(navigationChatKey)
}

export function chatDetailCacheKey(chatId: string) {
  if (!chatId) return 'chat-pending'
  return `chat-${chatId}`
}

export function uiMessagesToRows(
  messages: UIMessage[],
  existing?: ChatMessageRow[]
): ChatMessageRow[] {
  const existingById = new Map(existing?.map(row => [row.id, row.createdAt]))

  return messages.map(message => ({
    id: message.id,
    role: message.role,
    parts: message.parts,
    createdAt: (message.metadata as { createdAt?: string } | undefined)?.createdAt
      ?? existingById.get(message.id)
      ?? new Date().toISOString()
  }))
}

export function seedChatDetailCache(chatId: string, detail: ChatDetail) {
  if (!import.meta.client) return

  const nuxtApp = useNuxtApp()
  const key = chatDetailCacheKey(chatId)
  nuxtApp.payload.data[key] = detail

  const { data } = useNuxtData<ChatDetail>(key)
  data.value = detail
}

/**
 * Merge a patch into the cached chat detail. Messages are merged by id:
 * known rows are updated in place (keeping their createdAt), new rows are
 * appended — history is append-only.
 */
export function patchChatDetailCache(
  chatId: string,
  patch: { title?: string | null, messages?: ChatMessageRow[], sessionCursor?: ChatSessionCursor | null }
) {
  if (!import.meta.client) return

  const key = chatDetailCacheKey(chatId)
  const { data } = useNuxtData<ChatDetail>(key)
  if (!data.value) return

  let messages = data.value.messages ?? []
  if (patch.messages?.length) {
    const indexById = new Map(messages.map((row, index) => [row.id, index]))
    messages = [...messages]
    for (const row of patch.messages) {
      const index = indexById.get(row.id)
      if (index === undefined) {
        messages.push(row)
      } else {
        messages[index] = { ...row, createdAt: messages[index]!.createdAt }
      }
    }
  }

  data.value = { ...data.value, ...patch, messages }

  const nuxtApp = useNuxtApp()
  nuxtApp.payload.data[key] = data.value
}

const chatWrites = new Map<string, Promise<unknown>>()
const savedChats = new Set<string>()

/** Chats with a database row, created in this tab. A handoff alone does not mean the chat was saved. */
export function markChatSaved(chatId: string) {
  savedChats.add(chatId)
}

const deletedChats = new Set<string>()

/** A deleted chat is never saved again, and a detail read still in flight must not bring it back. */
export function markChatDeleted(chatId: string) {
  savedChats.delete(chatId)
  deletedChats.add(chatId)
}

export function isChatSaved(chatId: string) {
  return savedChats.has(chatId)
}

/**
 * A message is saved while it is already on its way to Nuxi, so anything that reads
 * or extends the chat row (its detail, a sync, the next message) waits for the save.
 */
export function trackChatWrite<T>(chatId: string, write: Promise<T>): Promise<T> {
  const done = write.catch(() => {}).finally(() => {
    if (chatWrites.get(chatId) === done) chatWrites.delete(chatId)
  })
  chatWrites.set(chatId, done)
  return write
}

export function waitForChatWrite(chatId: string) {
  return chatWrites.get(chatId)
}

const freshChatKey = (chatId: string) => `nuxi-fresh-chat:${chatId}`

export function markChatAsFresh(chatId: string) {
  if (!import.meta.client) return
  sessionStorage.setItem(freshChatKey(chatId), '1')
}

export function consumeFreshChat(chatId: string) {
  if (!import.meta.client) return false
  const key = freshChatKey(chatId)
  if (!sessionStorage.getItem(key)) return false
  sessionStorage.removeItem(key)
  return true
}

export function resolveChatRouteId(path: string, param: string | string[] | undefined) {
  if (typeof param === 'string' && param) return param
  if (Array.isArray(param) && param[0]) return param[0]

  const match = path.match(/^\/dashboard\/chat\/([^/]+)\/?$/)
  if (match?.[1]) return match[1]

  return readNavigationChatId()
}

export function useChatRouteId() {
  const route = useRoute()
  return computed(() => resolveChatRouteId(route.path, 'id' in route.params ? route.params.id : undefined))
}

export function useChatDetail(chatId: MaybeRefOrGetter<string>) {
  const route = useRoute()
  const { loggedIn } = useUserSession()
  const nuxtApp = useNuxtApp()

  const id = computed(() => {
    const value = toValue(chatId)
    if (value) return value
    return resolveChatRouteId(route.path, 'id' in route.params ? route.params.id : undefined)
  })

  const data = ref<ChatDetail | null>(null)
  const error = ref<Error | null>(null)
  const status = ref<'idle' | 'pending' | 'success' | 'error'>('idle')

  function readCache(chatIdValue: string) {
    const key = chatDetailCacheKey(chatIdValue)
    return (nuxtApp.payload.data[key] ?? nuxtApp.static.data[key]) as ChatDetail | undefined
  }

  let inflight: { id: string, promise: Promise<void> } | null = null
  let fetchSeq = 0

  async function fetchDetail(chatIdValue: string) {
    const token = ++fetchSeq
    // Only the latest request for the current id may write local state —
    // stale responses (id switch, forced refresh overlapping a normal one)
    // still seed the shared cache but are otherwise dropped.
    const isCurrent = () => token === fetchSeq && id.value === chatIdValue

    try {
      await waitForChatWrite(chatIdValue)
      const detail = await $fetch<ChatDetail>(`/api/chats/${chatIdValue}`)
      if (deletedChats.has(chatIdValue)) return
      // Seed the shared cache so navigating back to this chat resolves synchronously.
      nuxtApp.payload.data[chatDetailCacheKey(chatIdValue)] = detail
      if (!isCurrent()) return
      data.value = detail
      status.value = 'success'
    } catch (err) {
      if (!isCurrent()) return
      data.value = null
      error.value = err as Error
      status.value = 'error'
    }
  }

  function refresh(options?: { force?: boolean }): Promise<void> {
    const chatIdValue = id.value

    if (!loggedIn.value || !chatIdValue) {
      data.value = null
      error.value = null
      status.value = 'success'
      return Promise.resolve()
    }

    if (!options?.force) {
      const cached = readCache(chatIdValue)
      if (cached) {
        data.value = cached
        error.value = null
        status.value = 'success'
        return Promise.resolve()
      }
      // Join an in-flight fetch instead of starting a second request.
      if (inflight?.id === chatIdValue) return inflight.promise
    }

    status.value = 'pending'
    error.value = null

    const promise = fetchDetail(chatIdValue).finally(() => {
      if (inflight?.promise === promise) inflight = null
    })
    inflight = { id: chatIdValue, promise }
    return promise
  }

  watch([id, loggedIn], () => {
    void refresh()
  }, { immediate: true })

  return { data, error, status, refresh }
}
