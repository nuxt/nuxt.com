<script setup lang="ts">
defineOptions({ inheritAttrs: false })

const props = defineProps<{ first?: string, second?: string }>()
const followUp = inject<{ enabled: Ref<boolean>, ask: (question: string, mode: 'send' | 'edit') => void }>('chat-follow-up')
const { rateLimitReached } = useNuxtAgent()
const sent = ref(false)
const suggestions = computed(() => {
  const seen = new Set<string>()
  return [props.first, props.second]
    .filter((value): value is string => typeof value === 'string')
    .map(parseFollowUp)
    .filter(({ text }) => text.length > 0 && text.length <= 200 && !seen.has(text) && !!seen.add(text))
})

function send(text: string) {
  sent.value = true
  followUp?.ask(text, 'send')
}

// The pills mount once the answer settles, after the chat stops following new content,
// so they would land below the fold. Bring them into view when the reader is at the end of the answer.
const reducedMotion = usePreferredReducedMotion()
function reveal(el: Element) {
  let scroller = el.parentElement
  while (scroller && !/auto|scroll/.test(getComputedStyle(scroller).overflowY)) scroller = scroller.parentElement
  if (!scroller || el.getBoundingClientRect().top > scroller.getBoundingClientRect().bottom) return
  scroller.scrollTo({ top: scroller.scrollHeight, behavior: reducedMotion.value === 'reduce' ? 'instant' : 'smooth' })
}
</script>

<template>
  <Transition
    appear
    enter-from-class="opacity-0 translate-y-1 motion-reduce:translate-y-0"
    enter-active-class="transition-[opacity,transform] duration-200 ease-out motion-reduce:transition-none"
    @enter="reveal"
  >
    <div
      v-if="followUp?.enabled.value && !rateLimitReached && !sent && suggestions.length"
      class="flex flex-wrap gap-2 pt-3 pb-1"
      role="group"
      aria-label="Suggested follow-ups"
      data-follow-up-suggestions
    >
      <div
        v-for="suggestion in suggestions"
        :key="suggestion.text"
        class="group/follow-up flex max-w-full items-stretch rounded-full bg-default text-xs text-muted shadow-xs ring ring-inset ring-accented transition-[color,box-shadow] duration-150 hover:text-highlighted hover:shadow-sm hover:ring-primary/40 motion-reduce:transition-none"
      >
        <UTooltip :text="suggestion.text" :disabled="suggestion.label === suggestion.text" :content="{ side: 'top' }">
          <button
            type="button"
            class="min-w-0 rounded-s-full py-1.5 ps-3 pe-2 text-left focus-visible:outline-2 focus-visible:outline-primary"
            :aria-label="`Send: ${suggestion.text}`"
            data-follow-up-send
            @click="send(suggestion.text)"
          >
            {{ suggestion.label }}
          </button>
        </UTooltip>
        <UTooltip text="Edit before sending" :content="{ side: 'top' }">
          <button
            type="button"
            class="grid shrink-0 place-items-center rounded-e-full border-s border-accented ps-1.5 group-hover/follow-up:border-primary/40 pe-2.5 text-dimmed transition-colors hover:text-primary focus-visible:outline-2 focus-visible:outline-primary"
            :aria-label="`Edit before sending: ${suggestion.text}`"
            data-follow-up-edit
            @click="followUp?.ask(suggestion.text, 'edit')"
          >
            <UIcon name="i-lucide-pencil" class="size-3" />
          </button>
        </UTooltip>
      </div>
    </div>
  </Transition>
</template>
