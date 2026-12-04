<script setup lang="ts">
// "What does a monthly budget buy?" Pick a budget and a model: the big number is
// solved Nuxt tasks per working day; the bars compare every model at that budget.
const props = defineProps<{ models: { model: string, solved: number, per: number, open?: boolean }[] }>()

const budgets = [20, 50, 100, 200]
const budget = ref(100)
const pick = ref('GLM 5.3')

const sorted = computed(() => [...props.models].sort((a, b) => a.per - b.per))
const top = computed(() => budget.value / sorted.value[0]!.per)
const sel = computed(() => props.models.find(m => m.model === pick.value)!)
const month = computed(() => Math.floor(budget.value / sel.value.per))
const day = useTransition(computed(() => month.value / 21), { duration: 450 })
const monthT = useTransition(month, { duration: 450 })
</script>

<template>
  <div class="grid gap-10 pt-10 lg:grid-cols-[320px_minmax(0,1fr)] lg:gap-16">
    <div>
      <div class="inline-flex rounded-full border border-default p-[3px]" role="radiogroup" aria-label="Monthly budget per developer">
        <button
          v-for="b in budgets"
          :key="b"
          type="button"
          role="radio"
          :aria-checked="budget === b"
          class="h-7 rounded-full px-3 font-mono text-[12px]/none tabular-nums transition-colors"
          :class="budget === b ? 'bg-elevated text-highlighted' : 'text-dimmed hover:text-default'"
          @click="budget = b"
        >
          ${{ b }}
        </button>
      </div>
      <p class="mt-2 font-mono text-[11px] text-dimmed">
        per developer, per month
      </p>

      <p class="mt-10 font-heading text-[72px]/none font-medium tracking-[-0.045em] text-highlighted tabular-nums sm:text-[88px]/none">
        {{ Math.floor(day) }}
      </p>
      <p class="mt-3 text-[15px] text-muted">
        solved Nuxt tasks a working day
      </p>
      <p class="mt-4 font-mono text-[11px]/[1.7] text-dimmed">
        <span class="text-highlighted">{{ sel.model }}</span> · {{ sel.solved }}/32 first try<br>
        ${{ sel.per.toFixed(2) }} per solved task · ≈ {{ Math.round(monthT) }} a month
      </p>
    </div>

    <ul class="flex flex-col gap-1" aria-label="Solved tasks a month at this budget">
      <li v-for="m in sorted" :key="m.model">
        <button
          type="button"
          class="group grid w-full grid-cols-[120px_minmax(0,1fr)_44px] items-center gap-3 py-[5px] text-left sm:grid-cols-[132px_minmax(0,1fr)_60px]"
          :aria-pressed="pick === m.model"
          @click="pick = m.model"
        >
          <span class="truncate font-mono text-[11px]/none transition-colors" :class="pick === m.model ? 'text-highlighted' : 'text-dimmed group-hover:text-default'">
            {{ m.model }}<span v-if="m.open" class="ms-1.5 hidden text-primary/80 sm:inline">open</span>
          </span>
          <span class="relative h-1.5 rounded-full bg-(--hair)">
            <span
              class="absolute inset-y-0 left-0 rounded-full transition-[width,background-color] duration-500 ease-out"
              :class="pick === m.model ? 'bg-primary' : 'bg-(--ui-border-accented) group-hover:bg-(--ui-text-dimmed)'"
              :style="{ width: `${Math.max(0.6, (budget / m.per) / top * 100)}%` }"
            />
          </span>
          <span class="text-right font-mono text-[11px]/none text-muted tabular-nums">{{ Math.floor(budget / m.per).toLocaleString('en-US') }}</span>
        </button>
      </li>
    </ul>
  </div>
</template>
