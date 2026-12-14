<script setup lang="ts">
import type { ComarkPlugin, Node } from 'comark'
import { streamWordSegmenter } from '../../composables/useStreamedText'

const props = defineProps<{
  value: string
  streaming: boolean
  animate?: boolean
  showFollowUps?: boolean
}>()

const emit = defineEmits<{ pending: [value: boolean], followUp: [question: string, mode: 'send' | 'edit'] }>()
const { text, pending } = useStreamedText(() => props.value, () => props.streaming, props.animate)
provide('chat-follow-up', {
  enabled: computed(() => !!props.showFollowUps && !pending.value),
  ask: (question: string, mode: 'send' | 'edit') => emit('followUp', question, mode)
})
// Keep the same word nodes when the turn settles, including a one-word reply.
const animate = props.animate || props.streaming
// Each parse can rebuild or move part of the tree, and a CSS animation restarts whenever its
// element, or any ancestor, is recreated, moved or shown again: words already on screen would
// fade in again. So each word records when it first appeared (`data-seen`) and gets one Web
// Animation when its element appears, started from that moment (see `revealWords`); a word
// older than `revealMs` gets none. Words are told apart by text and occurrence (the third
// "calls"), not position, which shifts whenever a word moves into or out of inline code.
const revealMs = 240
const firstSeen = new Map<string, number>()
function wordNode(segment: string, words: { count: Map<string, number>, now: number }): Node {
  const occurrence = words.count.get(segment) ?? 0
  words.count.set(segment, occurrence + 1)
  const key = `${occurrence}:${segment}`
  const seen = firstSeen.get(key) ?? words.now
  firstSeen.set(key, seen)
  return ['span', { 'class': 'nuxi-stream-word', 'data-seen': String(seen) }, segment]
}
function wrapWords(node: Node, words: { count: Map<string, number>, now: number }): Node[] {
  if (typeof node === 'string') {
    return Array.from(streamWordSegmenter.segment(node), ({ segment }) => /^\s+$/u.test(segment) ? segment : wordNode(segment, words))
  }
  // The parser reuses blocks it already built, so some words arrive wrapped. Count them too,
  // or every later repeat of the same word would take the wrong `data-seen`.
  if (node[1]?.class === 'nuxi-stream-word') return [wordNode(String(node[2]), words)]
  if (!node[0] || ['pre', 'code', 'source-link', 'follow-ups'].includes(node[0])) return [node]
  return [[node[0], node[1], ...node.slice(2).flatMap(child => wrapWords(child as Node, words))]]
}
const plugins: ComarkPlugin[] = [{
  name: 'nuxi-stream-words',
  post(state) {
    if (!animate) return
    const words = { count: new Map<string, number>(), now: performance.now() }
    state.tree.nodes = state.tree.nodes.flatMap(node => wrapWords(node, words))
  }
}]
// Wraps the async markdown component, whose own root is a placeholder until it resolves.
const root = useTemplateRef<HTMLElement>('root')
const motion = usePreferredReducedMotion()
const reveal: Keyframe[] = [{ opacity: 0.35, color: 'color-mix(in srgb, var(--ui-primary) 25%, currentColor)' }, { opacity: 1 }]
const revealed = new WeakSet<HTMLElement>()
function revealWords() {
  if (motion.value === 'reduce') return
  const now = Number(document.timeline.currentTime)
  for (const word of root.value?.querySelectorAll<HTMLElement>('.nuxi-stream-word') ?? []) {
    const elapsed = now - Number(word.dataset.seen)
    if (elapsed < revealMs && !revealed.has(word)) {
      revealed.add(word)
      word.animate(reveal, { duration: revealMs, easing: 'ease-out' }).currentTime = elapsed
    }
  }
}
if (animate) useMutationObserver(root, revealWords, { childList: true, subtree: true })

watch(pending, value => emit('pending', value), { immediate: true, flush: 'post' })
onBeforeUnmount(() => emit('pending', false))
</script>

<template>
  <div ref="root" class="contents">
    <AgentComark
      :value="text"
      :streaming="pending"
      :plugins="plugins"
      class="nuxi-stream-text"
    />
  </div>
</template>
