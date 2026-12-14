<script setup lang="ts">
import { models, tasks } from '#build/agent-evals'

const budgets = [20, 50, 100, 200]
const budget = ref(200)
const sorted = models.flatMap(m => m.per ? [{ ...m, per: m.per }] : []).sort((a, b) => a.per - b.per)
// Keep a common scale so halving the budget also halves the bars.
const scale = sorted[0] ? Math.max(...budgets) / sorted[0].per : 0
const rows = computed(() => sorted.map(model => ({ ...model, month: Math.floor(budget.value / model.per) })))
const selectedIndex = ref(0)
const selected = computed(() => rows.value[selectedIndex.value])
const month = computed(() => selected.value?.month ?? 0)
const reduced = usePreferredReducedMotion()
const count = useTransition(month, { duration: 450, disabled: computed(() => reduced.value === 'reduce') })
const perDay = computed(() => (count.value / 21).toLocaleString('en-US', { maximumFractionDigits: count.value < 21 ? 1 : 0 }))
</script>

<template>
  <section aria-label="Monthly API budget calculator">
    <LandingAgentsHeading
      id="cost"
      index="03"
      :title="selected ? `How far does $${budget} go?` : 'What does a build cost?'"
    >
      <template v-if="selected">
        {{ selected.model }} averaged <strong class="font-medium text-highlighted">${{ selected.per.toFixed(3) }} per solved task</strong>. Pick a model and budget to estimate how many similar Nuxt tasks it could solve.
      </template>
    </LandingAgentsHeading>
    <div v-if="selected" class="grid gap-y-5 lg:grid-cols-[300px_minmax(0,1fr)] lg:grid-rows-[auto_1fr] lg:gap-x-12 lg:gap-y-1">
      <div class="estimate self-start bg-default max-lg:py-3">
        <fieldset>
          <legend class="mb-2 font-mono text-xs text-muted lg:mb-3 lg:text-[11px]">
            Monthly API budget
          </legend>
          <div class="grid grid-cols-4 rounded-full border border-default p-[3px] lg:inline-flex">
            <label
              v-for="b in budgets"
              :key="b"
              class="grid h-11 cursor-pointer place-items-center rounded-full font-mono text-[13px] tabular-nums transition-colors has-focus-visible:outline-2 has-focus-visible:outline-primary lg:h-8 lg:px-4 lg:text-xs"
              :class="budget === b ? 'bg-inverted text-inverted' : 'text-muted hover:text-highlighted'"
            >
              <input v-model="budget" type="radio" name="budget" :value="b" class="sr-only">
              ${{ b }}
            </label>
          </div>
        </fieldset>
        <div class="mt-4 grid grid-cols-[auto_1fr] items-center gap-x-4 lg:mt-10 lg:block">
          <p class="flex items-center gap-2 font-mono text-xs text-default">
            <span class="size-1.5 rounded-full bg-primary" />
            {{ selected.model }}
          </p>
          <p class="col-start-1 row-span-2 row-start-1 font-heading text-[min(11vw,52px)]/none font-medium tracking-[-0.045em] text-highlighted tabular-nums lg:mt-2 lg:text-[88px]/none" aria-hidden="true">
            {{ Math.round(count).toLocaleString('en-US') }}
          </p>
          <p class="text-sm text-highlighted lg:mt-2 lg:text-base" aria-live="polite" aria-atomic="true">
            <span class="sr-only">{{ selected.model }} at ${{ budget }}: {{ month }}</span>
            <span class="max-lg:hidden">estimated tasks solved per month</span>
            <span class="lg:hidden">est. tasks per month</span>
          </p>
        </div>
      </div>

      <fieldset class="min-w-0 text-xs tabular-nums sm:text-[13px] lg:row-span-2 lg:col-start-2 lg:row-start-1">
        <legend class="sr-only">
          Choose a model
        </legend>
        <div class="row mb-2 border-b border-(--hair) pb-3 text-xs text-muted" aria-hidden="true">
          <span>Choose a model</span>
          <span class="text-end">Per solve</span>
          <span class="text-end sm:col-span-2">Tasks<span class="max-sm:hidden"> for ${{ budget }}</span></span>
        </div>
        <label
          v-for="(m, i) in rows"
          :key="m.model"
          class="row relative -mx-2 h-13 cursor-pointer rounded-md px-2 text-default transition-colors hover:bg-muted hover:text-highlighted has-checked:bg-primary/6 has-checked:text-highlighted has-focus-visible:outline-2 has-focus-visible:outline-primary sm:h-11 lg:h-10"
        >
          <span class="flex items-center gap-2.5">
            <input v-model="selectedIndex" type="radio" name="model" :value="i" class="size-3 shrink-0 scroll-mt-64 appearance-none rounded-full border border-accented outline-none checked:border-primary checked:bg-primary checked:shadow-[inset_0_0_0_2px_var(--ui-bg)] lg:scroll-mt-24">
            {{ m.model }}
          </span>
          <span class="text-end font-mono text-xs text-muted">${{ m.per.toFixed(3) }}<span class="sr-only"> per solved task</span></span>
          <span class="track relative flex h-1.5 items-center max-sm:col-span-full max-sm:row-start-2 sm:h-3" aria-hidden="true">
            <span class="bar relative h-full rounded-[1px] ease-out motion-safe:transition-[width] motion-safe:duration-450" :style="{ width: `${m.month / scale * 100}%` }" />
          </span>
          <span class="text-end font-mono text-xs" :class="selectedIndex === i && 'text-green-700 dark:text-primary'">
            {{ m.month.toLocaleString('en-US') }}<span class="sr-only"> solves per month</span>
          </span>
        </label>
      </fieldset>
      <div>
        <p class="mb-2 text-sm text-muted tabular-nums lg:mb-6">
          About {{ perDay }} a day over 21 workdays.
        </p>
        <p class="max-w-[44ch] text-sm/6 text-pretty text-muted">
          We divide the cost of all {{ tasks.length }} tasks, including misses (<span class="text-default">${{ (selected.per * selected.solved).toFixed(2) }}</span> at API list prices), by the <span class="text-default">{{ selected.solved }} first-try passes</span>.
        </p>
        <NuxtLink to="/evals" class="mt-3 inline-flex items-center gap-1.5 text-sm font-medium text-highlighted transition-colors hover:text-primary max-lg:min-h-11">
          See the runs
          <UIcon name="i-lucide-arrow-right" class="size-3.5" />
        </NuxtLink>
      </div>
    </div>
  </section>
</template>

<style scoped>
@media (width < 1024px) and (height >= 540px) {
  .estimate {
    position: sticky;
    top: var(--ui-header-height);
    z-index: 10;
    border-bottom: 1px solid var(--hair);
  }
}
.track::before {
  content: '';
  position: absolute;
  inset-inline: 0;
  border-bottom: 1px dotted var(--ui-border-accented);
}
.row {
  display: grid;
  grid-template-columns: 1fr 60px 56px;
  align-items: center;
  align-content: center;
  gap: 6px;
}
.bar {
  background: repeating-linear-gradient(-45deg, var(--ui-text-dimmed) 0 1px, var(--ui-border) 1px 4px);
  box-shadow: inset -1px 0 var(--ui-text-dimmed);
}
.row:hover .bar { background: var(--ui-text-dimmed); }
.row:has(:checked) .bar {
  background: linear-gradient(to right, color-mix(in oklab, var(--ui-primary) 20%, var(--ui-bg)), var(--ui-primary));
  box-shadow: inset -1px 0 var(--seam-accent);
}
@media (min-width: 640px) {
  .row { grid-template-columns: 152px 60px 1fr 48px; gap: 20px; }
}
</style>
