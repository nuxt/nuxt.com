<script setup lang="ts">
const stats = [
  {
    label: 'Interaction latency',
    value: '10.05',
    detail: 'Server-rendered, 2nd of 10',
    alt: 'Client-rendered 10.29 ms, 2nd of 10'
  },
  {
    label: 'Interaction work to commit',
    value: '2.86',
    detail: 'Server-rendered, 2nd of 10',
    alt: 'Client-rendered 3.19 ms, 2nd of 10'
  }
]
</script>

<template>
  <AgentsLabH4Section
    id="performance"
    label="performance"
    title="Fast for people too"
    lede="Second of ten on interaction in e18e's framework benchmark."
    :pair="false"
  >
    <div class="relative">
      <div class="grid border-y border-default max-sm:divide-y sm:grid-cols-2 sm:divide-x divide-default">
        <div
          v-for="(stat, i) in stats"
          :key="stat.label"
          class="flex flex-col gap-4 py-[clamp(24px,3vw,40px)]"
          :class="i === 0 ? 'sm:pe-[clamp(16px,2.4vw,32px)]' : 'sm:ps-[clamp(16px,2.4vw,32px)]'"
        >
          <p class="font-mono text-[11px] uppercase tracking-[0.08em] text-dimmed">
            {{ stat.label }}
          </p>
          <p class="font-heading text-[64px]/none font-medium tracking-[-0.04em] text-highlighted tabular-nums sm:text-[88px]/none">
            {{ stat.value }}<span class="ms-2 text-[28px] tracking-[-0.02em] text-muted sm:text-[36px]">ms</span>
          </p>
          <div class="flex flex-col gap-1">
            <p class="text-[15px] text-default">
              {{ stat.detail }}
            </p>
            <p class="text-[13px] text-muted">
              {{ stat.alt }}
            </p>
          </div>
          <div
            class="mt-2 flex items-center gap-2"
            role="img"
            aria-label="Placed 2nd of 10"
          >
            <span
              v-for="n in 10"
              :key="n"
              class="size-2 rounded-full"
              :class="n === 2 ? 'bg-primary' : 'bg-[var(--seam-ink-3)]'"
            />
          </div>
        </div>
      </div>

      <div class="mt-4 flex flex-wrap items-center justify-between gap-x-6 gap-y-2 text-sm/normal text-muted">
        <p>Source: e18e framework benchmark, Nuxt 4.7, measured November 2026.</p>
        <UButton
          to="https://frameworks.e18e.dev/run-time/"
          target="_blank"
          label="See the full results"
          variant="link"
          trailing-icon="i-lucide-arrow-up-right"
          class="px-0 min-h-11 text-[15px]"
        />
      </div>
    </div>
  </AgentsLabH4Section>
</template>
