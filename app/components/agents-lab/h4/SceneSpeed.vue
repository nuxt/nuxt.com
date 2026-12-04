<script setup lang="ts">
// Interaction results from the e18e framework benchmark (Nuxt 4.7, November 2026).
// Each row of dots is the ten frameworks measured; the filled one is Nuxt's place.
const stats = [
  { label: 'Interaction latency', value: '10.05', place: 2, alt: 'Client-rendered: 10.29 ms, also 2nd' },
  { label: 'Work to commit an interaction', value: '2.86', place: 2, alt: 'Client-rendered: 3.19 ms, also 2nd' }
]
</script>

<template>
  <div class="grid gap-10 pt-10 sm:grid-cols-2 sm:gap-12">
    <div v-for="s in stats" :key="s.label" class="flex flex-col">
      <p class="font-mono text-[11px]/none tracking-[0.06em] text-dimmed uppercase">
        {{ s.label }}
      </p>
      <p class="mt-5 font-heading text-[56px]/none font-medium tracking-[-0.045em] text-highlighted tabular-nums sm:text-[72px]/none">
        {{ s.value }}<span class="ms-1.5 text-[24px] tracking-[-0.02em] text-dimmed sm:text-[28px]">ms</span>
      </p>
      <div class="mt-5 flex items-center gap-3">
        <span class="flex gap-1.5" role="img" :aria-label="`${s.place}nd of 10, server-rendered`">
          <span v-for="n in 10" :key="n" class="size-1.5 rounded-full" :class="n === s.place ? 'bg-primary' : 'bg-(--ui-border-accented)'" />
        </span>
        <span class="font-mono text-[11px]/none text-muted">2nd of 10, server-rendered</span>
      </div>
      <p class="mt-2 font-mono text-[11px]/none text-dimmed">
        {{ s.alt }}
      </p>
    </div>
  </div>
</template>
