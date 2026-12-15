<script setup lang="ts">
const root = ref<HTMLElement>()
const visible = useElementVisibility(root, { threshold: 0.5 })
const motion = useAgentsMotion()
const before = 53.63
const after = 0.62
const t = ref(before)
let raf = 0
let t0 = 0

function frame(now: number) {
  t.value = Math.min(Math.max(0, now - t0) / 1000, before)
  if (t.value < before) raf = requestAnimationFrame(frame)
}

function finish() {
  cancelAnimationFrame(raf)
  t.value = before
}

function play() {
  t.value = 0
  t0 = performance.now()
  raf = requestAnimationFrame(frame)
}

watch([visible, motion], ([inView, animate], [wasInView]) => {
  if (!inView || !animate) finish()
  else if (!wasInView) play()
})
onBeforeUnmount(() => cancelAnimationFrame(raf))

const rows = [
  { label: 'Nuxt 4.6 (opt-in)', time: after, primary: true },
  { label: 'Previous $fetch', time: before, primary: false }
]
</script>

<template>
  <div ref="root" class="flex min-h-[280px] flex-col font-mono text-[11px] text-muted sm:text-[13px]">
    <div class="flex items-end gap-5">
      <p class="font-heading text-[64px]/none font-medium tracking-[-0.045em] text-highlighted tabular-nums sm:text-[80px]/none">
        {{ after }}<span class="ms-1 text-[32px] tracking-[-0.02em] text-dimmed sm:text-[38px]">s</span>
      </p>
      <p class="pb-1 leading-[1.65]">
        <span class="text-highlighted">Typed $fetch</span><br>200 call sites
      </p>
    </div>

    <div class="flex flex-1 flex-col justify-evenly">
      <div v-for="r in rows" :key="r.label" class="flex flex-col gap-2">
        <div class="flex flex-wrap items-center justify-between gap-x-2">
          <span>{{ r.label }}</span>
          <span class="flex items-center gap-1.5 tabular-nums" :class="r.primary ? 'text-green-700 dark:text-primary' : 'text-muted'">
            <template v-if="t < r.time">{{ t.toFixed(1) }} / {{ r.time }} s</template>
            <template v-else-if="r.primary">
              <UIcon name="i-lucide-check" class="size-3" />
              Passed in {{ r.time }} s
            </template>
            <template v-else>Failed (TS2589) in {{ r.time }} s</template>
          </span>
        </div>
        <div class="flex h-5 items-center lg:h-7">
          <span class="duration relative h-full rounded-[2px]" :style="{ width: `${r.time / before * 100}%` }">
            <span
              class="absolute inset-0 origin-left rounded-[2px]"
              :class="r.primary ? 'bg-primary' : 'elapsed'"
              :style="{ transform: `scaleX(${Math.min(t / r.time, 1)})` }"
            />
          </span>
          <span v-if="r.primary" class="saved ml-2 flex flex-1 items-center gap-2 text-[10px] tabular-nums sm:gap-3 sm:text-[11px]">
            {{ (before - after).toFixed(2) }} s earlier
          </span>
        </div>
      </div>
      <div class="relative h-7 text-[10px] tabular-nums" aria-hidden="true">
        <span
          v-for="i in Math.floor(before) + 1"
          :key="i"
          class="absolute w-px bg-accented"
          :class="(i - 1) % 5 ? 'h-1' : 'h-2'"
          :style="{ left: `${(i - 1) / before * 100}%` }"
        >
          <span v-if="(i - 1) % 10 === 0" class="absolute top-3 whitespace-nowrap" :class="i > 1 && '-translate-x-1/2'">{{ i - 1 }}s</span>
        </span>
        <span v-if="t < before" class="pointer absolute h-1.5 w-2 -translate-x-1/2 bg-inverted" :style="{ left: `${t / before * 100}%` }" />
      </div>
    </div>
    <div class="flex items-center justify-between border-t border-(--hair) pt-2.5">
      <span>3,000 typed routes</span>
      <button
        type="button"
        class="inline-flex h-11 items-center gap-2 rounded-sm text-default transition-colors hover:text-primary focus-visible:outline-primary sm:h-8"
        @click="t < before ? finish() : play()"
      >
        {{ t < before ? 'Skip to result' : 'Replay in real time' }}
        <UIcon :name="t < before ? 'i-lucide-skip-forward' : 'i-lucide-rotate-ccw'" class="size-3.5" />
      </button>
    </div>
  </div>
</template>

<style scoped>
.duration {
  background: repeating-linear-gradient(-45deg, var(--ui-border-accented) 0 1px, var(--ui-bg-elevated) 1px 4px);
}
.elapsed {
  background: linear-gradient(to right, var(--ui-border-accented), var(--ui-text-dimmed));
  box-shadow: inset -1px 0 var(--ui-text);
}
.saved::before, .saved::after {
  content: '';
  flex: 1;
  height: 9px;
  border-inline-start: 1px solid var(--ui-text-dimmed);
  background: linear-gradient(var(--ui-border-accented) 0 0) center / 100% 1px no-repeat;
}
.saved::after { scale: -1 1; }
.pointer { clip-path: polygon(0 0, 100% 0, 50% 100%); }
</style>
