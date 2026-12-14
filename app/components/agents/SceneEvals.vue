<script setup lang="ts">
import { models, tasks } from '#build/agent-evals'

const total = models.length * tasks.length
const passed = models.reduce((sum, row) => sum + row.solved, 0)
const examples: Record<string, string> = {
  'nuxt-000-fix-data-fetching': 'Fetch data on the server',
  'nuxt-016-hydration-mismatch': 'Show when a page loaded',
  'nuxt-020-fix-nuxt-module': 'Fix a broken Nuxt module'
}
const columns = tasks.map((task, i) => {
  const name = task.replace(/^nuxt-(ui-|content-)?\d+-/, '$1').replaceAll('-', ' ')
    .replace(/^ui /, 'UI · ').replace(/^content /, 'Content · ')
    .replace(/nuxt(\d)?/g, (_, version) => version ? `Nuxt ${version}` : 'Nuxt')
    .replace(/\b(seo|api|html)\b/g, s => s.toUpperCase())
  return {
    index: i,
    featured: task in examples,
    name: examples[task] ?? name[0]!.toUpperCase() + name.slice(1),
    passes: models.filter(row => row.runs[i] === '1').length
  }
})
const featured = columns.filter(column => column.featured)
const unanimous = columns.filter(column => column.passes === models.length).length

const root = ref<HTMLElement>()
const seen = useElementVisibility(root, { threshold: 0.3 })
const index = ref(featured[0]?.index ?? 0)
const selected = computed(() => columns[index.value]!)

function inspect(event: PointerEvent) {
  if (event.pointerType !== 'mouse' || event.buttons) return
  const { left, width } = (event.currentTarget as HTMLElement).getBoundingClientRect()
  index.value = Math.max(0, Math.min(tasks.length - 1, Math.floor((event.clientX - left) / width * tasks.length)))
}
</script>

<template>
  <div ref="root" class="@container" :class="{ seen }">
    <div class="grid gap-8 @4xl:grid-cols-[300px_minmax(0,1fr)] @4xl:gap-12">
      <div>
        <div class="flex items-end gap-4">
          <p class="font-heading text-[64px]/none font-medium tracking-[-0.045em] text-highlighted tabular-nums sm:text-[80px]/none">
            {{ Math.round(passed / total * 100) }}<span class="ms-1 text-[32px] tracking-[-0.02em] text-dimmed sm:text-[38px]">%</span>
          </p>
          <p class="pb-1 font-mono text-[11px]/[1.65] text-muted">
            <span class="text-highlighted">{{ passed }} of {{ total }} runs</span><br>passed on the first try
          </p>
        </div>
        <p class="mt-3 text-sm/6 text-muted">
          On {{ unanimous }} of {{ tasks.length }} tasks, every model passed.
        </p>
        <div v-if="featured.length" class="mt-5" role="group" aria-label="Explore example tasks">
          <button
            v-for="column in featured"
            :key="column.index"
            type="button"
            :aria-pressed="index === column.index"
            class="-mx-2 flex h-11 w-[calc(100%+1rem)] items-center gap-2.5 rounded-md px-2 text-start text-sm text-muted transition-colors hover:bg-muted hover:text-highlighted focus-visible:outline-primary aria-pressed:bg-primary/6 aria-pressed:text-highlighted"
            @click="index = column.index"
          >
            <span class="size-1.5 rounded-full" :class="index === column.index ? 'bg-primary' : 'bg-accented'" />
            {{ column.name }}
            <span class="ms-auto font-mono text-xs tabular-nums" :class="index === column.index && 'text-green-700 dark:text-primary'">
              {{ column.passes }}/{{ models.length }}<span class="sr-only"> models passed</span>
            </span>
          </button>
        </div>
        <NuxtLink to="/evals" class="mt-5 inline-flex items-center gap-1.5 text-sm font-medium text-highlighted transition-colors hover:text-primary">
          See all {{ tasks.length }} tasks
          <UIcon name="i-lucide-arrow-right" class="size-3.5" />
        </NuxtLink>
      </div>

      <div class="min-w-0">
        <div class="mb-4 flex items-center gap-2 font-mono text-[11px] text-muted">
          <span class="me-auto">Select a task</span>
          <span class="pass size-1.5 rounded-full" /> Passed
          <span class="fail ms-2 size-1.5 rounded-full" /> Missed
        </div>
        <div class="flex items-stretch gap-2 font-mono text-xs sm:gap-4">
          <ul class="shrink-0 font-sans text-muted" aria-label="First-try passes by model">
            <li class="h-8 text-dimmed" aria-hidden="true">
              Model
            </li>
            <li v-for="m in models" :key="m.model" class="h-5 leading-5" :class="{ 'text-highlighted': m.runs[index] !== '1' }">
              {{ m.model }}<span class="sr-only">: {{ m.runs[index] === '1' ? 'Passed' : 'Missed' }} “{{ selected.name }}”. Suite total: {{ m.solved }} of {{ tasks.length }}.</span>
            </li>
          </ul>
          <div class="matrix relative flex flex-1 rounded-sm has-focus-visible:outline-2 has-focus-visible:outline-offset-4 has-focus-visible:outline-primary" :style="{ '--columns': tasks.length }">
            <span
              v-for="(column, x) in columns"
              :key="column.name"
              aria-hidden="true"
              class="column relative flex min-w-0 flex-1 flex-col items-center"
              :class="{ active: x === index }"
            >
              <span class="relative flex h-8 justify-center text-[10px] text-dimmed tabular-nums">
                <span v-if="x === 0 || (x + 1) % 8 === 0">{{ String(x + 1).padStart(2, '0') }}</span>
                <span class="tick absolute bottom-1.5 w-px bg-accented" :class="x === 0 || (x + 1) % 8 === 0 ? 'h-2' : 'h-1'" />
              </span>
              <span v-for="(m, y) in models" :key="m.model" class="grid h-5 place-items-center">
                <span
                  class="dot rounded-full"
                  :class="m.runs[x] === '1' ? 'pass' : 'fail'"
                  :style="{ '--d': `${x * 12 + y * 34}ms` }"
                />
              </span>
            </span>
            <input
              v-model.number="index"
              type="range"
              min="0"
              :max="tasks.length - 1"
              aria-label="Explore first-try results by task"
              :aria-valuetext="`${selected.name}: ${selected.passes} of ${models.length} models passed`"
              class="absolute inset-0 m-0 size-full cursor-ew-resize touch-pan-y appearance-none opacity-0"
              @pointermove="inspect"
            >
          </div>
          <ul class="text-right text-muted tabular-nums max-sm:hidden" aria-hidden="true">
            <li class="h-8 text-dimmed">
              Total
            </li>
            <li v-for="m in models" :key="m.model" class="h-5 leading-5">
              {{ m.solved }}<span class="text-dimmed">/{{ tasks.length }}</span>
            </li>
          </ul>
        </div>

        <div class="mt-4 flex items-center gap-2 border-t border-(--hair) pt-2.5 font-mono text-[11px] tabular-nums sm:gap-3">
          <span class="text-dimmed max-sm:hidden">{{ String(index + 1).padStart(2, '0') }} / {{ tasks.length }}</span>
          <span class="flex min-w-0 flex-1 items-center justify-between gap-2" aria-live="polite" aria-atomic="true">
            <span class="text-highlighted">{{ selected.name }}</span>
            <span class="shrink-0 text-muted">{{ selected.passes }}/{{ models.length }}<span class="max-sm:hidden"> models</span></span>
          </span>
          <div class="flex">
            <button
              v-for="step in [-1, 1]"
              :key="step"
              type="button"
              :aria-label="step < 0 ? 'Previous task' : 'Next task'"
              class="grid size-8 place-items-center rounded-md text-muted transition-colors hover:bg-elevated hover:text-highlighted focus-visible:outline-primary"
              @click="index = (index + step + tasks.length) % tasks.length"
            >
              <UIcon :name="step < 0 ? 'i-lucide-chevron-left' : 'i-lucide-chevron-right'" class="size-4" />
            </button>
          </div>
        </div>
      </div>
    </div>
  </div>
</template>

<style scoped>
.matrix { container-type: inline-size; }
/* Native ranges stop half a thumb short of either edge. Match it to one column
   so tapping, dragging and hovering resolve to the same task. */
.matrix input::-webkit-slider-thumb { width: calc(100cqw / var(--columns)); height: 100%; appearance: none; }
.matrix input::-moz-range-thumb { width: calc(100cqw / var(--columns)); border: none; }
.active::before {
  content: '';
  position: absolute;
  inset: 2rem 0 0;
  border-radius: 4px;
  background: color-mix(in oklab, var(--ui-primary) 12%, transparent);
}
.active .tick {
  width: 8px;
  height: 5px;
  background: var(--seam-accent);
  clip-path: polygon(0 0, 100% 0, 50% 100%);
}
.dot {
  width: min(56cqw / var(--columns), 6px);
  aspect-ratio: 1;
}
.pass { background: var(--ui-primary); }
.fail { box-shadow: inset 0 0 0 1px var(--ui-text-muted); }
.active .dot { scale: 1.35; }
.active .fail { background: var(--ui-bg); box-shadow: inset 0 0 0 1px var(--ui-text-highlighted); }

@media (prefers-reduced-motion: no-preference) {
  .dot { transition: scale 120ms ease; }
  .seen .dot { animation: resolve 360ms ease var(--d) backwards; }
  @keyframes resolve {
    from { opacity: 0.15; }
  }
}
</style>
