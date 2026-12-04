<script setup lang="ts">
// Text that resolves from the hero's noise glyphs the first time it scrolls into view.
// Use on monospaced or tabular text so the width never changes.
const props = defineProps<{ text: string, digits?: boolean }>()

const NOISE = '.:-+/\\<>{}[]()=_*~^|'
const out = ref(props.text)
const el = ref<HTMLElement>()

function run() {
  const src = [...props.text]
  const dur = props.digits ? 900 : 560
  const at = src.map((_, i) => (i / src.length) * 0.55 + Math.random() * 0.45)
  const t0 = performance.now()
  const step = (now: number) => {
    const p = (now - t0) / dur
    out.value = src.map((ch, i) => {
      if (ch === ' ' || p >= at[i]!) return ch
      if (props.digits) return /\d/.test(ch) ? String(Math.floor(Math.random() * 10)) : ch
      return NOISE[Math.floor(Math.random() * NOISE.length)]
    }).join('')
    if (p < 1) requestAnimationFrame(step)
    else out.value = props.text
  }
  requestAnimationFrame(step)
}

let io: IntersectionObserver | undefined
onBeforeUnmount(() => io?.disconnect())
onMounted(() => {
  if (!el.value || matchMedia('(prefers-reduced-motion: reduce)').matches) return
  io = new IntersectionObserver(([e]) => {
    if (!e?.isIntersecting) return
    io?.disconnect()
    run()
  }, { rootMargin: '0px 0px -12% 0px' })
  io.observe(el.value)
})
</script>

<template>
  <span ref="el" :aria-label="text"><span aria-hidden="true">{{ out }}</span></span>
</template>
