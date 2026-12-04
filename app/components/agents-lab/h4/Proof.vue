<script setup lang="ts">
interface Stat {
  key: string
  value: string
  unit: string
  label: string
  detail: string
  to: string
  cells: number
  lit: number[]
}

const stats: Stat[] = [
  { key: 'evals', value: '91', unit: '%', label: 'Agent runs right on the first try', detail: '320 of 352 runs, 11 models, 32 tasks', to: '/evals', cells: 24, lit: Array.from({ length: 22 }, (_, i) => i) },
  { key: 'typecheck', value: '0.6', unit: 's', label: 'Typecheck, 3,000 typed routes', detail: 'Down from 53 s', to: 'https://github.com/nuxt/nuxt/pull/36238', cells: 24, lit: [0] },
  { key: 'nuxt.com/mcp', value: '13', unit: 'tools', label: 'In the Nuxt MCP server', detail: 'Docs, modules, deploy guides, releases', to: '#connect-your-agent', cells: 13, lit: Array.from({ length: 13 }, (_, i) => i) },
  { key: 'e18e', value: '2nd', unit: 'of 10', label: 'Interaction latency', detail: '10.05 ms, e18e framework benchmark', to: 'https://frameworks.e18e.dev/run-time/', cells: 10, lit: [1] }
]

const root = ref<HTMLElement>()
const seen = ref(false)
let io: IntersectionObserver | undefined
onBeforeUnmount(() => io?.disconnect())
onMounted(() => {
  if (!root.value) return
  io = new IntersectionObserver(([e]) => {
    if (!e?.isIntersecting) return
    seen.value = true
    io?.disconnect()
  }, { rootMargin: '0px 0px -15% 0px' })
  io.observe(root.value)
})
</script>

<template>
  <section ref="root" aria-label="In numbers" class="proof" :class="{ seen }">
    <UContainer>
      <div class="stats grid border-y border-default">
        <NuxtLink
          v-for="(s, i) in stats"
          :key="s.key"
          :to="s.to"
          :target="s.to.startsWith('http') ? '_blank' : undefined"
          class="stat group relative flex flex-col"
        >
          <span class="flex items-center justify-between font-mono text-dimmed key">
            <AgentsLabH4Scramble :text="s.key" />
            <UIcon :name="s.to.startsWith('#') ? 'i-lucide-arrow-down' : s.to.startsWith('http') ? 'i-lucide-arrow-up-right' : 'i-lucide-arrow-right'" class="size-3.5 opacity-0 transition-opacity group-hover:opacity-100" />
          </span>
          <span class="value font-heading text-highlighted">
            <AgentsLabH4Scramble :text="s.value" digits /><span class="unit text-muted">{{ s.unit }}</span>
          </span>
          <span aria-hidden="true" class="cells">
            <i
              v-for="c in s.cells"
              :key="c"
              :class="{ on: s.lit.includes(c - 1) }"
              :style="{ transitionDelay: `${i * 90 + c * 22}ms` }"
            />
          </span>
          <span class="text-sm font-medium text-highlighted">{{ s.label }}</span>
          <span class="mt-1 text-[13px] text-muted">{{ s.detail }}</span>
        </NuxtLink>
      </div>
    </UContainer>
  </section>
</template>

<style scoped>
.stat {
  padding: 28px 0 32px;
  transition: background-color 0.2s;
}

.stat + .stat {
  border-top: 1px solid var(--ui-border);
}

.key {
  font-size: 11px;
  line-height: 16px;
  letter-spacing: 0.06em;
  text-transform: uppercase;
}

.value {
  margin-top: 20px;
  font-size: 48px;
  line-height: 1;
  font-weight: 500;
  letter-spacing: -0.03em;
  font-variant-numeric: tabular-nums;
}

.unit {
  margin-inline-start: 6px;
  font-size: 20px;
  letter-spacing: -0.01em;
}

.cells {
  display: flex;
  gap: 5px;
  margin: 20px 0 18px;
  height: 4px;
}

.cells i {
  width: 4px;
  height: 4px;
  border-radius: 999px;
  background: var(--f-dot);
  transition: background-color 0.4s;
}

.seen .cells i.on {
  background: var(--ui-primary);
}

@media (min-width: 640px) {
  .stats {
    grid-template-columns: repeat(2, minmax(0, 1fr));
  }

  .stat {
    padding-inline: 24px;
  }

  .stat + .stat {
    border-top: 0;
  }

  .stat:nth-child(odd) {
    padding-left: 0;
  }

  .stat:nth-child(even) {
    padding-right: 0;
    border-left: 1px solid var(--ui-border);
  }

  .stat:nth-child(n + 3) {
    border-top: 1px solid var(--ui-border);
  }
}

@media (min-width: 1024px) {
  .stats {
    grid-template-columns: repeat(4, minmax(0, 1fr));
  }

  .stat,
  .stat:nth-child(odd),
  .stat:nth-child(even) {
    padding-inline: 24px;
  }

  .stat:nth-child(n + 2) {
    border-left: 1px solid var(--ui-border);
  }

  .stat:nth-child(n + 3) {
    border-top: 0;
  }

  .stat:first-child {
    padding-left: 0;
  }

  .stat:last-child {
    padding-right: 0;
  }
}

@media (prefers-reduced-motion: reduce) {
  .cells i {
    transition: none;
  }
}
</style>
