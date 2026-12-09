<script setup lang="ts">
import type { UIMessage } from 'ai'
import { lastChatHandoffKey, readChatHandoff } from '../../composables/eve/handoff'
import { isChatSaved, waitForChatWrite } from '../../composables/useChatDetail'

const {
  isOpen,
  isAgentEnabled,
  isAgentDockedBreakpoint,
  currentPage,
  pageContextDismissed,
  pendingPrompt
} = useNuxtAgent()
const { loggedIn, user } = useUserSession()
const { chatList } = useChats()

type ActiveChat = { id: string, messages: UIMessage[], sessionCursor?: ChatSessionCursor | null }
// The panel unmounts on the chat page: come back to the conversation the user was on.
const active = shallowRef<ActiveChat>({ id: lastChatHandoffKey(user.value?.id ?? null) ?? crypto.randomUUID(), messages: [] })
const chatId = computed(() => active.value.id)
const initialMessages = computed(() => active.value.messages)
let loadToken = 0
const reducedMotion = usePreferredReducedMotion()

function startNewChat() {
  const token = ++loadToken
  const reset = async () => {
    if (token !== loadToken) return
    active.value = { id: crypto.randomUUID(), messages: [] }
    await nextTick()
  }

  // The keyed chat is replaced on reset, so capture its avatar before unmounting it.
  if (import.meta.client && isOpen.value && !pendingPrompt.value && reducedMotion.value !== 'reduce' && document.startViewTransition) {
    const transition = document.startViewTransition(reset)
    void transition.ready.catch(() => {})
  } else {
    void reset()
  }
}

async function setActiveChat(id: string) {
  if (id === active.value.id) return
  const token = ++loadToken
  try {
    const data = await $fetch<ChatDetail>(`/api/chats/${id}`)
    if (token !== loadToken) return
    active.value = {
      id,
      messages: dbRowsToUIMessages(data.messages ?? []),
      sessionCursor: data.sessionCursor ?? null
    }
  } catch {
    if (token === loadToken) {
      active.value = { id: crypto.randomUUID(), messages: [] }
    }
  }
}

// The chat page takes over this chat, live turn included. A docked panel stays open,
// so going back to the docs shows the same conversation beside the page.
// A signed-in chat page needs the saved row, so it waits for a save still in flight and
// falls back to a new chat when there is none.
async function openFullScreen() {
  const id = active.value.id
  const token = loadToken
  if (loggedIn.value) await waitForChatWrite(id)
  // The user picked or started another chat while the save finished.
  if (token !== loadToken) return
  const saved = isChatSaved(id) || !!chatList.value?.some(c => c.id === id)
  const canContinue = readChatHandoff(id, user.value?.id ?? null) && (!loggedIn.value || saved)
  if (!isAgentDockedBreakpoint.value) isOpen.value = false
  navigateTo(canContinue ? `/dashboard/chat/${id}` : '/dashboard/chat')
}

// The chat (Eve client, prompt, messages, shaders) is a multi-MB chunk: load it on first open, not on every page.
const hasOpened = ref(false)
watch(isOpen, (value) => {
  if (value) hasOpened.value = true
}, { immediate: true })

provide<{
  chatId: Ref<string>
  startNewChat: () => void
  setActiveChat: (id: string) => Promise<void>
}>('agent-panel', { chatId, startNewChat, setActiveChat })

watch(pendingPrompt, (prompt) => {
  if (prompt) startNewChat()
})

const chatRef = useTemplateRef('chatRef')
const activeElement = useActiveElement()
const isPromptFocused = computed(() =>
  activeElement.value?.tagName === 'TEXTAREA' && !!unrefElement(chatRef)?.contains(activeElement.value)
)

// Matching shortcuts always preventDefault, so `tab` must only be registered while it applies.
defineShortcuts(computed(() => ({
  meta_i: {
    handler: () => {
      if (!isAgentEnabled.value) return
      isOpen.value = !isOpen.value
    },
    usingInput: true
  },
  meta_o: {
    handler: () => {
      if (!isOpen.value || !loggedIn.value) return
      startNewChat()
    },
    usingInput: true
  },
  tab: isOpen.value && currentPage.value && isPromptFocused.value
    ? {
        handler: () => {
          pageContextDismissed.value = !pageContextDismissed.value
        },
        usingInput: true
      }
    : undefined
})))
</script>

<template>
  <AgentPanelShell v-model:open="isOpen" :docked="isAgentDockedBreakpoint">
    <template #title>
      <AgentChatSwitcher v-if="loggedIn" class="min-w-0" />
      <span v-else class="inline-flex items-center gap-2 min-w-0">
        <span class="truncate">Nuxi</span>
        <UBadge variant="subtle" size="sm" class="shrink-0">
          Beta
        </UBadge>
      </span>
    </template>

    <template #actions>
      <UTooltip text="New chat" :kbds="loggedIn ? ['meta', 'O'] : undefined">
        <UButton icon="i-lucide-plus" color="neutral" variant="ghost" aria-label="New chat" @click="startNewChat" />
      </UTooltip>
      <UTooltip text="Open full screen">
        <UButton icon="i-lucide-maximize" color="neutral" variant="ghost" @click="openFullScreen" />
      </UTooltip>
    </template>

    <template #close>
      <UTooltip text="Close" :kbds="['meta', 'i']">
        <UButton icon="i-lucide-x" color="neutral" variant="ghost" aria-label="Close" @click="isOpen = false" />
      </UTooltip>
    </template>

    <LazyAgentPanelChat
      v-if="hasOpened"
      ref="chatRef"
      :key="chatId"
      :chat-id="chatId"
      :initial-messages="initialMessages"
      :session-cursor="active.sessionCursor"
    />
  </AgentPanelShell>
</template>
