<script setup lang="ts">
import type { UIMessage } from 'ai'

const props = defineProps<{
  title: string
  summary: string
}>()

const chatId = inject<Ref<string>>('chat-id')
const chatMessages = inject<Ref<UIMessage[]>>('chat-messages')
const { loggedIn } = useUserSession()

const feedback = ref('')
const state = ref<'idle' | 'submitting' | 'success' | 'error'>('idle')
const errorMessage = ref('Something went wrong, try again.')
const issueUrl = ref<string | null>(null)
const dismissed = ref(false)

function serializeMessages(messages: UIMessage[]) {
  const result: { role: 'user' | 'assistant', text: string }[] = []
  for (const msg of messages) {
    if (msg.role !== 'user' && msg.role !== 'assistant') continue
    const text = msg.parts
      .filter((part): part is { type: 'text', text: string } => part.type === 'text' && typeof part.text === 'string')
      .map(part => part.text.trim())
      .filter(Boolean)
      .join(' ')
    if (text) result.push({ role: msg.role, text: text.slice(0, 2000) })
  }
  return result.slice(-50)
}

async function submit() {
  state.value = 'submitting'
  errorMessage.value = 'Something went wrong, try again.'

  try {
    // Signed-in chats are read from the DB on the server; anonymous chats only live in memory.
    const messages = !loggedIn.value && chatMessages?.value?.length
      ? serializeMessages(chatMessages.value)
      : undefined
    const result = await $fetch<{ url: string }>('/api/agent/feedback', {
      method: 'POST',
      body: {
        chatId: chatId?.value,
        title: props.title.slice(0, 80),
        summary: props.summary.slice(0, 2000),
        userFeedback: feedback.value.trim() || undefined,
        messages: messages?.length ? messages : undefined
      }
    })
    issueUrl.value = result.url
    state.value = 'success'
    if (chatId?.value) {
      recordFeedbackOutcome(chatId.value, { state: 'submitted', title: props.title })
    }
  } catch (error) {
    const err = error as {
      statusCode?: number
      status?: number
      statusMessage?: string
      data?: { message?: string, why?: string }
    }
    const status = err?.statusCode ?? err?.status
    if (status === 429) {
      errorMessage.value = 'Too many reports today, try again tomorrow.'
    }
    if (chatId?.value) {
      recordFeedbackOutcome(chatId.value, {
        state: 'failed',
        title: props.title,
        status,
        message: err?.data?.why ?? err?.data?.message ?? err?.statusMessage
      })
    }
    state.value = 'error'
  }
}
</script>

<template>
  <div v-if="!dismissed" class="rounded-lg border border-default bg-elevated/50 overflow-hidden">
    <template v-if="state === 'success'">
      <div class="flex items-center gap-2.5 px-3 py-2.5">
        <UIcon name="i-lucide-circle-check" class="size-4 text-success shrink-0" />
        <span class="text-sm text-highlighted">Feedback sent, thank you!</span>
      </div>
    </template>

    <template v-else>
      <div class="px-3 pt-2.5 pb-2">
        <UTextarea
          v-model="feedback"
          :rows="2"
          :maxlength="2000"
          :disabled="state === 'submitting'"
          placeholder="Anything to add? (optional)"
          size="sm"
          autoresize
          class="w-full"
        />
      </div>

      <p class="px-3 pt-1 pb-2 text-xs text-dimmed">
        The conversation context is automatically attached.
      </p>
      <div class="flex items-center gap-2 px-3 py-2 border-t border-default">
        <UButton
          size="xs"
          color="neutral"
          variant="subtle"
          label="Report issue"
          leading-icon="i-lucide-send"
          :loading="state === 'submitting'"
          @click="submit"
        />
        <span v-if="state === 'error'" class="text-xs text-error">{{ errorMessage }}</span>
        <UButton
          v-else
          size="xs"
          color="neutral"
          variant="ghost"
          label="Dismiss"
          :disabled="state === 'submitting'"
          class="text-muted"
          @click="dismissed = true"
        />
      </div>
    </template>
  </div>
</template>
