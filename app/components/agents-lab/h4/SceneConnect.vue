<script setup lang="ts">
// A short exchange with an agent connected to nuxt.com/mcp. Messages appear in turn.
const root = ref<HTMLElement>()
const visible = useElementVisibility(root, { threshold: 0.4 })
const shown = ref(0)
const timers: ReturnType<typeof setTimeout>[] = []

function play() {
  timers.forEach(clearTimeout)
  shown.value = 0;
  [300, 1300, 2600, 3600].forEach((ms, i) => timers.push(setTimeout(() => (shown.value = i + 1), ms)))
  timers.push(setTimeout(play, 9000))
}

watch(visible, (v) => {
  timers.forEach(clearTimeout)
  if (!v) return
  if (window.matchMedia('(prefers-reduced-motion: reduce)').matches) shown.value = 4
  else play()
})
onBeforeUnmount(() => timers.forEach(clearTimeout))
</script>

<template>
  <div ref="root" class="absolute inset-x-0 top-0 flex justify-end pt-10" aria-hidden="true">
    <div class="flex w-full max-w-[400px] flex-col gap-2.5">
      <div class="msg bubble user max-w-[300px] self-end rounded-[14px] rounded-br-[4px] px-3.5 py-2.5 text-[13px]/[1.5]" :class="{ in: shown >= 1 }">
        How do I add a server route?
      </div>

      <div class="msg flex items-center gap-2 self-start" :class="{ in: shown >= 2 }">
        <span class="grid size-6 place-items-center rounded-full border border-(--hair) bg-default text-dimmed">
          <UIcon name="i-lucide-bot" class="size-3.5" />
        </span>
        <span class="call inline-flex h-8 items-center gap-2 rounded-full border border-(--hair) px-3 font-mono text-[11px]/none">
          <UIcon :name="shown >= 3 ? 'i-lucide-check' : 'i-lucide-loader'" class="size-3" :class="shown >= 3 ? 'text-primary' : 'spin text-dimmed'" />
          <span class="text-muted">get-documentation-page</span>
          <span class="text-dimmed">/docs/guide/…/server</span>
        </span>
      </div>

      <div class="msg bubble agent ms-8 max-w-[340px] self-start rounded-[14px] rounded-tl-[4px] px-3.5 py-2.5 text-[13px]/[1.55]" :class="{ in: shown >= 3 }">
        Create <code class="font-mono text-[12px] text-primary">server/api/hello.ts</code> and export a <code class="font-mono text-[12px] text-highlighted">defineEventHandler()</code>.
      </div>
      <div class="msg bubble agent ms-8 max-w-[340px] self-start rounded-[14px] rounded-tl-[4px] px-3.5 py-2.5 text-[13px]/[1.55]" :class="{ in: shown >= 4 }">
        Nuxt serves it at <code class="font-mono text-[12px] text-highlighted">/api/hello</code>. No config needed.
      </div>
    </div>
  </div>
</template>

<style scoped>
.msg {
  opacity: 0;
  transform: translateY(6px);
  transition: opacity 0.45s ease, transform 0.45s cubic-bezier(0.2, 0.8, 0.2, 1);
}

.msg.in { opacity: 1; transform: none; }

.bubble {
  border: 1px solid var(--hair);
  color: var(--ui-text-highlighted);
}

.bubble.user { background: var(--ui-bg-elevated); }
.bubble.agent { background: var(--ui-bg); }
.call { background: var(--ui-bg); }

:global(.dark) .bubble.agent,
:global(.dark) .call { background: var(--ui-bg-muted); }

.spin { animation: spin 1s linear infinite; }

@keyframes spin {
  to { transform: rotate(360deg); }
}

@media (prefers-reduced-motion: reduce) {
  .msg { transition: none; }
}
</style>
