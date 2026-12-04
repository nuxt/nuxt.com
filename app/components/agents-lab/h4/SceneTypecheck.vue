<script setup lang="ts">
// Both typechecks start together and run in real time: 0.6 s finishes,
// the 53 s one is still crawling. Restarts each time the scene comes back on screen.
const root = ref<HTMLElement>()
const visible = useElementVisibility(root, { threshold: 0.5 })
const t = ref(0)
let raf = 0
let t0 = 0

function frame(now: number) {
  t.value = Math.min((now - t0) / 1000, 53)
  if (t.value < 53) raf = requestAnimationFrame(frame)
}

watch(visible, (v) => {
  cancelAnimationFrame(raf)
  if (!v) return
  if (window.matchMedia('(prefers-reduced-motion: reduce)').matches) {
    t.value = 53
    return
  }
  t0 = performance.now()
  raf = requestAnimationFrame(frame)
})
onBeforeUnmount(() => cancelAnimationFrame(raf))

const fast = computed(() => Math.min(t.value, 0.6))
const rows = computed(() => [
  { label: 'typed $fetch, opt-in', time: fast.value, done: t.value >= 0.6, primary: true },
  { label: 'before', time: t.value, done: t.value >= 53, primary: false }
])
</script>

<template>
  <div ref="root" class="absolute inset-0 pt-10">
    <p class="font-heading text-[72px]/none font-medium tracking-[-0.045em] text-highlighted tabular-nums sm:text-[96px]/none">
      {{ fast.toFixed(1) }}<span class="ms-1 text-[36px] tracking-[-0.02em] text-dimmed sm:text-[44px]">s</span>
    </p>

    <div class="mt-8 flex flex-col gap-6">
      <div v-for="r in rows" :key="r.label" class="flex flex-col gap-2.5">
        <div class="flex items-end justify-between font-mono text-[11px]/none">
          <span class="text-dimmed">{{ r.label }}</span>
          <span class="flex items-center gap-1.5 tabular-nums" :class="r.primary ? 'text-primary' : 'text-muted'">
            <UIcon v-if="r.done" name="i-lucide-check" class="size-3" />
            <span v-else-if="t > 0" class="spin size-2.5 rounded-full border border-current border-t-transparent" />
            {{ r.time.toFixed(1) }} s
          </span>
        </div>
        <!-- To scale: 0.6 s is 1.1% of 53 s -->
        <div class="relative h-2 overflow-hidden rounded-full bg-elevated">
          <span
            class="absolute inset-y-0 left-0 rounded-full"
            :class="r.primary ? 'bg-primary' : 'bg-(--ui-border-accented)'"
            :style="{ width: `max(8px, ${(r.time / 53) * 100}%)` }"
          />
        </div>
      </div>
    </div>

    <p class="mt-4 font-mono text-[11px]/none text-dimmed">
      Real time, bars to scale
    </p>
  </div>
</template>

<style scoped>
.spin { animation: spin 0.8s linear infinite; }

@keyframes spin {
  to { transform: rotate(360deg); }
}
</style>
