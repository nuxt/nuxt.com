<script setup lang="ts">
// The current eval run, one row per model and one dot per Nuxt task: filled when the
// model got it right on the first try. Copied from public/agent-results.json (exported
// November 2026, current-tier models, tasks in eval order) so the page doesn't ship it.
const rows = [
  { model: 'Claude Fable 5.2', runs: '11111111111111111111011111111111' },
  { model: 'Claude Opus 5.5', runs: '11111111111111111111101111111111' },
  { model: 'Kimi K3.1 Pro', runs: '11111111111111111111011111111111' },
  { model: 'GLM 5.3', runs: '11110111111111111111111111111111' },
  { model: 'GPT 6.2 Sol', runs: '11101111111111111111111111111111' },
  { model: 'Gemini 4 Neon', runs: '11111111111111111111101111110111' },
  { model: 'Grok 4.7', runs: '11111111111111111111001111111111' },
  { model: 'Claude Sonnet 5.5', runs: '11111111111111111101011110111111' },
  { model: 'GPT 6.2 Astra', runs: '11101101111111111110101111110111' },
  { model: 'MiniMax M3', runs: '11100101111111111101011110111101' },
  { model: 'DeepSeek V4 Pro', runs: '11100111011111010101011110111111' }
]

const root = ref<HTMLElement>()
const visible = useElementVisibility(root, { threshold: 0.3 })
const seen = ref(false)
watch(visible, (v) => {
  if (v) seen.value = true
})
</script>

<template>
  <div ref="root" class="absolute inset-0 pt-10" :class="{ seen }">
    <div class="flex items-end gap-6">
      <p class="font-heading text-[64px]/none font-medium tracking-[-0.045em] text-highlighted tabular-nums sm:text-[80px]/none">
        91<span class="ms-1 text-[32px] tracking-[-0.02em] text-dimmed sm:text-[38px]">%</span>
      </p>
      <dl class="flex gap-5 pb-1.5 font-mono text-[11px]/none">
        <div class="flex flex-col gap-1.5">
          <dt class="text-dimmed">
            median run
          </dt>
          <dd class="text-highlighted tabular-nums">
            4 min 40 s
          </dd>
        </div>
        <div class="flex flex-col gap-1.5">
          <dt class="text-dimmed">
            median cost
          </dt>
          <dd class="text-highlighted tabular-nums">
            $0.21
          </dd>
        </div>
      </dl>
    </div>

    <ul class="mt-7 flex flex-col gap-[5px]" aria-label="First-try results per model, one dot per task">
      <li v-for="(r, y) in rows" :key="r.model" class="flex h-[9px] items-center gap-3">
        <span class="w-[96px] shrink-0 truncate font-mono text-[10px]/none text-dimmed sm:w-[124px]">{{ r.model }}</span>
        <span class="flex gap-[3px] sm:gap-[5px]" role="img" :aria-label="`${r.runs.replace(/0/g, '').length} of 32`">
          <span
            v-for="(c, x) in r.runs"
            :key="x"
            class="dot size-1 rounded-full sm:size-1.5"
            :class="c === '1' ? 'pass' : 'fail'"
            :style="{ '--d': `${x * 14 + y * 45}ms` }"
          />
        </span>
      </li>
    </ul>
  </div>
</template>

<style scoped>
.dot {
  background: var(--ui-border);
  transition: background-color 0.4s ease var(--d), box-shadow 0.4s ease var(--d);
}

.seen .pass { background: var(--ui-primary); }
.seen .fail { background: transparent; box-shadow: inset 0 0 0 1px var(--ui-border-accented); }

@media (prefers-reduced-motion: reduce) {
  .dot { transition: none; }
}
</style>
