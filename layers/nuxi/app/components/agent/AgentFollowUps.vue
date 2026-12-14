<script setup lang="ts">
import type { FollowUpActions } from '../../utils/ai'

defineOptions({ inheritAttrs: false })

const props = defineProps<{ first?: string, second?: string }>()
const actions = inject<Ref<FollowUpActions | undefined>>('chat-follow-ups')
const { rateLimitReached } = useNuxtAgent()
// The pill shows exactly what it sends, so drop any Markdown the model slipped in.
const suggestions = computed(() => [props.first, props.second].map(raw => typeof raw === 'string' ? raw.replace(/\*\*|`/g, '').trim() : '').filter(Boolean) as string[])

// The pills appear once the answer settles, after the chat stops following new content,
// so bring them into view, unless the reader has scrolled away from the end.
const reducedMotion = usePreferredReducedMotion()
function reveal(el: Element) {
  const bottom = Math.min(window.innerHeight, el.closest('.nuxi-chat-thread')?.getBoundingClientRect().bottom ?? Infinity)
  if (el.getBoundingClientRect().top < bottom) {
    el.scrollIntoView({ block: 'nearest', behavior: reducedMotion.value === 'reduce' ? 'instant' : 'smooth' })
  }
}
</script>

<template>
  <Transition appear enter-from-class="opacity-0 translate-y-1" enter-active-class="transition duration-200 ease-out motion-reduce:transition-none" @enter="reveal">
    <div v-if="actions && !rateLimitReached && suggestions.length" class="flex flex-col items-start gap-1.5 pt-3 pb-1" role="group" aria-label="Suggested follow-ups">
      <div
        v-for="text in suggestions"
        :key="text"
        class="group/follow-up flex max-w-full rounded-lg bg-default text-xs/snug text-muted shadow-xs ring ring-inset ring-accented transition hover:text-highlighted hover:shadow-sm hover:ring-primary/40"
      >
        <button type="button" class="min-w-0 py-1.5 ps-3 pe-2.5 text-left text-pretty" @click="actions.send(text)">
          {{ text }}
        </button>
        <UTooltip text="Edit before sending">
          <button
            type="button"
            class="flex items-center border-s border-accented ps-1.5 pe-2.5 text-dimmed transition-colors group-hover/follow-up:border-primary/40 hover:text-primary"
            :aria-label="`Edit before sending: ${text}`"
            @click="actions.edit(text)"
          >
            <UIcon name="i-lucide-pencil" class="size-3" />
          </button>
        </UTooltip>
      </div>
    </div>
  </Transition>
</template>
