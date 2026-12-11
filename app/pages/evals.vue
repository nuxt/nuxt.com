<script setup lang="ts">
import { h, resolveComponent } from 'vue'
import type { TableColumn, TableRow, TabsItem } from '@nuxt/ui'
import rawData from '~~/public/agent-results.json'

const UButton = resolveComponent('UButton')
const UBadge = resolveComponent('UBadge')
const UAvatar = resolveComponent('UAvatar')
const UTooltip = resolveComponent('UTooltip')
const UIcon = resolveComponent('UIcon')
const UProgress = resolveComponent('UProgress')

definePageMeta({
  heroBackground: 'opacity-70 -z-10'
})

// Types
interface EvalResultItem {
  evalPath: string
  // A current model hasn't run this eval yet; it counts as not passed.
  notAvailable?: boolean
  costUsd?: number
  result: {
    success: boolean
    duration: number
    firstRunSuccess?: boolean
    passedRuns?: number
    totalRuns?: number
  }
}

interface Experiment {
  name: string
  timestamp: string
  modelName: string
  agentHarness: string
  avgDuration?: number
  avgCostUsd?: number
  passAt1?: number
  // 1: current, rerun whenever the evals change. 2: previously measured.
  tier?: number
}

interface ModelRow {
  model: string
  agent: string
  timestamp: string
  totalEvals: number
  successes: number
  successRate: number
  passAt1?: number
  // 95% Wilson interval for passAt1, one trial per eval.
  passAt1Interval?: [number, number]
  avgDuration: number
  avgCost?: number
  tier: 1 | 2
  evals: EvalResultItem[]
}

interface DocsLink {
  label: string
  to: string
}

const { data: page } = await useAsyncData('evals', () => useContent('site').get('/evals'))
if (!page.value) {
  throw createError({ statusCode: 404, statusMessage: 'Page not found', fatal: true })
}

// Data files: the document's fields live under `data`.
const pageData = computed(() => page.value!.data)

const title = pageData.value.head?.title || pageData.value.title
const description = pageData.value.head?.description || pageData.value.description

useSeoMeta({
  titleTemplate: '%s',
  title,
  description,
  ogDescription: description,
  ogTitle: title
})
useCanonical()
defineOgImage('Docs.takumi', {
  title,
  description
})

// The docs page that covers each eval, shown on the hardest evals
const docsLinks = computed<Record<string, DocsLink>>(() => pageData.value.docs || {})

// Build experiment map by name
const experimentMap = computed(() => {
  const map: Record<string, Experiment> = {}
  for (const exp of rawData.metadata.experiments) {
    map[exp.name] = exp
  }
  return map
})

// Sort by success rate, then first-try rate, then the cheaper model (unpriced last),
// then most recent run date first
function sortRows(a: ModelRow, b: ModelRow): number {
  if (b.successRate !== a.successRate) return b.successRate - a.successRate
  const aPassAt1 = a.passAt1 ?? -1
  const bPassAt1 = b.passAt1 ?? -1
  if (bPassAt1 !== aPassAt1) return bPassAt1 - aPassAt1
  const aCost = a.avgCost ?? Infinity
  const bCost = b.avgCost ?? Infinity
  if (aCost !== bCost) return aCost - bCost
  return new Date(b.timestamp).getTime() - new Date(a.timestamp).getTime()
}

// Process results into table rows
const allResults = computed<ModelRow[]>(() => {
  const rows: ModelRow[] = []
  for (const [experimentName, evals] of Object.entries(rawData.results)) {
    const experiment = experimentMap.value[experimentName]
    const successes = evals.filter(e => e.result.success).length
    rows.push({
      model: experiment?.modelName || experimentName,
      agent: experiment?.agentHarness || 'Unknown',
      timestamp: experiment?.timestamp || '',
      totalEvals: evals.length,
      successes,
      successRate: evals.length ? Math.round((successes / evals.length) * 100) : 0,
      passAt1: experiment?.passAt1,
      passAt1Interval: experiment?.passAt1 != null ? wilsonInterval(evals.filter(e => e.result.firstRunSuccess).length, evals.length) : undefined,
      avgDuration: experiment?.avgDuration ?? 0,
      avgCost: experiment?.avgCostUsd,
      tier: experiment?.tier === 2 ? 2 : 1,
      evals
    })
  }
  return rows.sort(sortRows)
})

const currentResults = computed(() => allResults.value.filter(r => r.tier === 1))

// Agent filter
const agents = computed(() => {
  return [...new Set(allResults.value.map(r => r.agent))]
})
const selectedAgents = ref<string[]>([])

// Category filter
// Every eval the current models run, in category order
const currentEvalPaths = computed(() => {
  const paths = [...new Set(currentResults.value.flatMap(r => r.evals.map(e => e.evalPath)))].sort()
  return EVAL_CATEGORIES.flatMap(category => paths.filter(path => getEvalCategory(path) === category))
})

const categoryCounts = computed(() => {
  const counts: Record<string, number> = {}
  for (const path of currentEvalPaths.value) {
    const category = getEvalCategory(path)
    counts[category] = (counts[category] || 0) + 1
  }
  return counts
})

const selectedCategory = ref('all')
const categoryItems = computed<TabsItem[]>(() => [
  { label: 'All', value: 'all' },
  ...EVAL_CATEGORIES.filter(category => categoryCounts.value[category]).map(category => ({ label: category, value: category }))
])

// Previously measured models are kept for reference but hidden by default
const showPrevious = ref(false)
const previousCount = computed(() => allResults.value.filter(r => r.tier === 2).length)

const filteredResults = computed(() => {
  let rows = allResults.value

  if (!showPrevious.value) {
    rows = rows.filter(r => r.tier === 1)
  }

  if (selectedAgents.value.length > 0) {
    rows = rows.filter(r => selectedAgents.value.includes(r.agent))
  }

  if (selectedCategory.value !== 'all') {
    rows = rows.map((r) => {
      const evals = r.evals.filter(e => getEvalCategory(e.evalPath) === selectedCategory.value)
      const successes = evals.filter(e => e.result.success).length
      const firstTries = evals.filter(e => e.result.firstRunSuccess).length
      const measured = evals.filter(e => !e.notAvailable)
      const priced = measured.filter(e => e.costUsd != null)
      return {
        ...r,
        evals,
        totalEvals: evals.length,
        successes,
        successRate: evals.length ? Math.round((successes / evals.length) * 100) : 0,
        // Recompute first-try rate from the filtered subset so the column and sort tiebreak
        // match the shown evals; keep undefined for older data that lacks firstRunSuccess.
        passAt1: r.passAt1 != null && evals.length ? firstTries / evals.length : undefined,
        passAt1Interval: r.passAt1 != null && evals.length ? wilsonInterval(firstTries, evals.length) : undefined,
        // Averages are plain means over the per-eval values, so they can be recomputed
        // from the filtered subset and still match the unfiltered experiment numbers.
        avgDuration: measured.length ? measured.reduce((sum, e) => sum + e.result.duration, 0) / measured.length / 1000 : 0,
        avgCost: priced.length ? priced.reduce((sum, e) => sum + (e.costUsd ?? 0), 0) / priced.length : undefined
      }
    }).sort(sortRows)
  }

  return rows
})

// Format exported date
const formattedDate = computed(() => {
  const date = new Date(rawData.metadata.exportedAt)
  return date.toLocaleDateString('en-US', { month: 'short', day: 'numeric', year: 'numeric' })
})

function formatShortDate(timestamp: string): string {
  return new Date(timestamp).toLocaleDateString('en-US', { month: 'short', day: 'numeric', year: 'numeric' })
}

// Model icon mapping (matched by lowercase prefix of model name)
const modelIconMap: Record<string, string> = {
  claude: 'i-simple-icons-anthropic',
  gpt: 'i-simple-icons-openai',
  cursor: 'i-simple-icons-cursor',
  gemini: 'i-simple-icons-googlegemini',
  devstral: 'i-simple-icons-mistralai',
  minimax: 'i-simple-icons-minimax',
  kimi: 'i-simple-icons-kimi',
  deepseek: 'i-simple-icons-deepseek',
  glm: 'i-simple-icons-zdotai',
  muse: 'i-simple-icons-meta',
  grok: 'i-custom-grok'
}

function getModelIcon(model: string): string {
  const lower = model.toLowerCase()
  for (const [key, icon] of Object.entries(modelIconMap)) {
    if (lower.startsWith(key)) return icon
  }
  return 'i-lucide-box'
}

// Format duration from ms to seconds
function formatDuration(ms: number): string {
  return `${(ms / 1000).toFixed(2)}s`
}

// Format average duration (already in seconds) as minutes and seconds
function formatAvgDuration(seconds: number): string {
  if (!seconds) return '—'
  // Round first so 179.6s reads 3m 00s, not 2m 60s
  const total = Math.round(seconds)
  const minutes = Math.floor(total / 60)
  const rest = total % 60
  return minutes ? `${minutes}m ${String(rest).padStart(2, '0')}s` : `${rest}s`
}

// Format cost in USD
function formatCost(usd?: number): string {
  if (usd == null) return '—'
  return `$${usd.toFixed(3)}`
}

function mean(values: number[]): number | undefined {
  return values.length ? values.reduce((sum, value) => sum + value, 0) / values.length : undefined
}

// Linked hover: a model hovered in the table, the cost chart or the matrix lights up in all three
const hoveredModel = ref<string | null>(null)

// Fastest and cheapest of the shown models
const bestDuration = computed(() => {
  const values = filteredResults.value.map(r => r.avgDuration).filter(Boolean)
  return values.length ? Math.min(...values) : undefined
})
const bestCost = computed(() => {
  const values = filteredResults.value.map(r => r.avgCost).filter((v): v is number => v != null)
  return values.length ? Math.min(...values) : undefined
})

// Average row of the shown models
const averages = computed(() => {
  const rows = filteredResults.value
  const evals = rows.reduce((sum, r) => sum + r.totalEvals, 0)
  const successes = rows.reduce((sum, r) => sum + r.successes, 0)
  return {
    successRate: evals ? Math.round((successes / evals) * 100) : 0,
    passAt1: mean(rows.map(r => r.passAt1).filter((v): v is number => v != null)),
    avgDuration: mean(rows.map(r => r.avgDuration).filter(Boolean)) ?? 0,
    avgCost: mean(rows.map(r => r.avgCost).filter((v): v is number => v != null))
  }
})

// The average row keeps the percentage aligned with the rows but has no bar
function successBar(rate: number, bar = true) {
  return h('div', { class: 'flex items-center gap-3 min-w-40' }, [
    bar ? h(UProgress, { modelValue: rate, size: 'sm', class: 'flex-1' }) : h('span', { class: 'flex-1' }),
    h('span', { class: 'w-10 text-right tabular-nums font-medium text-highlighted' }, `${rate}%`)
  ])
}

function formatPercent(value?: number): string {
  return value != null ? `${Math.round(value * 100)}%` : '—'
}

// Column header with its definition in a tooltip, focusable so keyboard users can open it
function headerWithInfo(label: string, description: string) {
  return () => h(UTooltip, { text: description }, () => h('span', {
    tabindex: 0,
    class: 'inline-flex items-center gap-1 rounded-sm focus-visible:outline-2 focus-visible:outline-offset-2 focus-visible:outline-primary'
  }, [
    h('span', {}, label),
    h(UIcon, { name: 'i-lucide-info', class: 'size-3.5 text-dimmed' })
  ]))
}

// Expanded rows state
const expanded = ref({})

// Toggle expand on row click
function onSelect(_e: Event, row: TableRow<ModelRow>) {
  row.toggleExpanded()
}

function onHover(_e: Event, row: TableRow<ModelRow> | null) {
  hoveredModel.value = row?.original.model ?? null
}

// Table columns
const columns: TableColumn<ModelRow>[] = [
  {
    id: 'expand',
    meta: {
      class: {
        th: 'w-0',
        td: 'w-0'
      }
    },
    cell: ({ row }) => h(UButton, {
      'color': 'neutral',
      'variant': 'ghost',
      'icon': 'i-lucide-chevron-right',
      'square': true,
      'size': 'sm',
      'aria-label': 'Expand',
      'ui': {
        leadingIcon: ['transition-transform', row.getIsExpanded() ? 'duration-200 rotate-90' : '']
      },
      'onClick': (e: Event) => {
        e.stopPropagation()
        row.toggleExpanded()
      },
      'class': 'group-hover:bg-elevated'
    })
  },
  {
    id: 'rank',
    header: '#',
    meta: {
      class: {
        th: 'w-0',
        td: 'w-0 tabular-nums'
      }
    },
    cell: ({ row }) => h('span', {}, row.index + 1)
  },
  {
    accessorKey: 'model',
    header: 'Model',
    cell: ({ row }) => h('div', { class: 'flex items-center gap-2.5' }, [
      h(UAvatar, { icon: getModelIcon(row.original.model), size: 'sm', class: 'ring ring-default ring-inset' }),
      h('span', { class: 'font-medium text-highlighted' }, row.original.model),
      h(UBadge, { color: 'neutral', variant: 'soft', size: 'sm' }, () => row.original.agent),
      row.original.tier === 2
        ? h(UTooltip, {
            text: `Previously measured on ${row.original.totalEvals} evals and not rerun since.`
          }, () => h(UBadge, { color: 'neutral', variant: 'outline', size: 'sm' }, () => formatShortDate(row.original.timestamp)))
        : null
    ]),
    footer: () => h('span', { class: 'ps-9.5' }, `Average of ${filteredResults.value.length} models`)
  },
  {
    accessorKey: 'successRate',
    header: headerWithInfo('Success Rate', 'Passed on any of 4 attempts. Not run yet counts as failed.'),
    cell: ({ row }) => successBar(row.original.successRate),
    footer: () => successBar(averages.value.successRate, false)
  },
  {
    accessorKey: 'passAt1',
    header: headerWithInfo('First Try', 'Passed on the first attempt, with its 95% confidence interval. Breaks ties, then the cheaper model goes first.'),
    meta: {
      class: {
        th: 'text-right',
        td: 'text-right tabular-nums'
      }
    },
    cell: ({ row }) => {
      const { passAt1, passAt1Interval } = row.original
      if (passAt1 == null) return h('span', {}, '—')
      return h('span', { class: 'whitespace-nowrap' }, [
        passAt1Interval ? h('span', { class: 'me-1.5 text-xs text-dimmed' }, formatInterval(passAt1Interval)) : null,
        formatPercent(passAt1)
      ])
    },
    footer: () => h('span', {}, formatPercent(averages.value.passAt1))
  },
  {
    accessorKey: 'avgDuration',
    header: headerWithInfo('Avg Time', 'Mean time per eval. The fastest is in green.'),
    meta: {
      class: {
        th: 'text-right',
        td: 'text-right tabular-nums'
      }
    },
    cell: ({ row }) => h('span', {
      class: row.original.avgDuration && row.original.avgDuration === bestDuration.value ? 'text-primary font-medium' : ''
    }, formatAvgDuration(row.original.avgDuration)),
    footer: () => h('span', {}, formatAvgDuration(averages.value.avgDuration))
  },
  {
    accessorKey: 'avgCost',
    header: headerWithInfo('Avg List Cost', 'Mean cost per eval at public list prices. A guide, not a bill. The cheapest is in green.'),
    meta: {
      class: {
        th: 'text-right',
        td: 'text-right tabular-nums'
      }
    },
    cell: ({ row }) => h('span', {
      class: row.original.avgCost != null && row.original.avgCost === bestCost.value ? 'text-primary font-medium' : ''
    }, formatCost(row.original.avgCost)),
    footer: () => h('span', {}, formatCost(averages.value.avgCost))
  }
]

// Expanded eval table columns
const evalColumns: TableColumn<EvalResultItem>[] = [
  {
    accessorKey: 'evalPath',
    header: 'Evaluation'
  },
  {
    id: 'score',
    header: 'Result',
    meta: {
      class: {
        th: 'text-center',
        td: 'text-center'
      }
    },
    cell: ({ row }) => {
      if (row.original.notAvailable) {
        return h('div', { class: 'flex items-center justify-center' }, [
          h(UTooltip, { text: 'Not run yet. Counts as not passed.' }, () => h(UBadge, { color: 'neutral', variant: 'outline' }, () => 'N/A'))
        ])
      }
      const { success, passedRuns, totalRuns } = row.original.result
      const children = [
        h(UBadge, {
          color: success ? 'success' : 'neutral',
          variant: success ? 'subtle' : 'outline'
        }, () => success ? 'Pass' : 'Fail')
      ]
      if (totalRuns && totalRuns > 1) {
        children.push(h(UTooltip, {
          text: `${passedRuns} of ${totalRuns} attempts passed`
        }, () => h(UBadge, {
          color: 'neutral',
          variant: 'subtle'
        }, () => `${passedRuns}/${totalRuns}`)))
      }
      return h('div', { class: 'flex items-center justify-center gap-1.5' }, children)
    }
  },
  {
    id: 'duration',
    header: 'Duration',
    meta: {
      class: {
        th: 'text-right',
        td: 'text-right'
      }
    },
    cell: ({ row }) => h('span', {}, row.original.notAvailable ? '—' : formatDuration(row.original.result.duration))
  }
]

// Previously measured rows are dimmed so current models stand out when both are shown,
// and the hovered model is highlighted
const tableMeta = {
  class: {
    tr: (row: TableRow<ModelRow>) => [
      row.original.tier === 2 ? 'opacity-60' : '',
      hoveredModel.value === row.original.model ? 'bg-elevated/50' : ''
    ].join(' ')
  }
}

// Stats under the hero
const perfectCount = computed(() => currentResults.value.filter(r => r.successRate === 100).length)

// Evals the current models missed, with who missed them. Not run yet isn't a miss.
const misses = computed(() => {
  const map: Record<string, string[]> = {}
  for (const row of currentResults.value) {
    for (const e of row.evals) {
      if (!e.result.success && !e.notAvailable) {
        (map[e.evalPath] ||= []).push(row.model)
      }
    }
  }
  return map
})

const stats = computed(() => [{
  icon: 'i-lucide-list-checks',
  title: `${currentEvalPaths.value.length} evals`,
  description: EVAL_CATEGORIES.filter(c => categoryCounts.value[c]).map(c => `${categoryCounts.value[c]} ${c}`).join(', ')
}, {
  icon: 'i-lucide-cpu',
  title: `${currentResults.value.length} models`,
  description: 'Rerun whenever the evals change'
}, {
  icon: 'i-lucide-trophy',
  title: `${perfectCount.value} at 100%`,
  description: 'Passed every eval within 4 attempts'
}, {
  icon: 'i-lucide-triangle-alert',
  title: `${Object.keys(misses.value).length} evals`,
  description: 'Missed by at least one model'
}])

// Cost chart: first-try rate against mean list cost, for the priced models
const costPoints = computed(() => filteredResults.value
  .filter(r => r.avgCost != null && r.avgCost > 0 && r.passAt1 != null)
  .map(r => ({ model: r.model, cost: r.avgCost!, rate: r.passAt1! * 100 })))

// Progress across generations of each model family. Older generations ran on fewer evals.
const FAMILIES = [
  { name: 'Claude Opus', pattern: /^Claude Opus (.+)$/ },
  { name: 'Claude Sonnet', pattern: /^Claude Sonnet (.+)$/ },
  { name: 'Claude Fable', pattern: /^Claude Fable (.+)$/ },
  { name: 'GPT Sol', pattern: /^GPT ([\d.]+) Sol\b/ },
  { name: 'GPT Astra', pattern: /^GPT ([\d.]+) Astra\b/ },
  { name: 'Gemini', pattern: /^Gemini (.+?)( Preview)?$/ },
  { name: 'Kimi', pattern: /^Kimi (.+)$/ },
  { name: 'MiniMax', pattern: /^MiniMax (.+)$/ },
  { name: 'Cursor Composer', pattern: /^Cursor Composer (.+)$/ }
]

const families = computed(() => {
  const all = FAMILIES.map(({ name, pattern }) => {
    const generations = allResults.value
      .map(r => ({ version: r.model.match(pattern)?.[1], model: r.model, rate: r.successRate }))
      .filter((g): g is { version: string, model: string, rate: number } => !!g.version)
      .sort((a, b) => a.version.localeCompare(b.version, 'en', { numeric: true }))
    return { name, generations }
  }).filter(f => f.generations.length > 1)

  // Every family shares the same y domain so slopes compare across cards
  const minY = Math.max(0, Math.floor((Math.min(...all.flatMap(f => f.generations.map(g => g.rate))) - 5) / 10) * 10)

  return all.map(({ name, generations }) => {
    const first = generations[0]!.rate
    const last = generations[generations.length - 1]!.rate
    const diff = last - first
    return {
      name,
      generations,
      minY,
      range: `${first}% → ${last}%`,
      diff,
      delta: `${diff > 0 ? '+' : diff < 0 ? '−' : '±'}${Math.abs(diff)} pts`
    }
  }).sort((a, b) => b.diff - a.diff)
})

// Hardest evals: missed by at least two current models
const hardestEvals = computed(() => Object.entries(misses.value)
  .filter(([, models]) => models.length > 1)
  .sort(([a, am], [b, bm]) => bm.length - am.length || a.localeCompare(b))
  .slice(0, 6)
  .map(([path, models]) => ({ path, models, category: getEvalCategory(path), docs: docsLinks.value[path] })))
</script>

<template>
  <UPage v-if="pageData">
    <UPageHero
      :title="pageData.title"
      :description="pageData.description"
      :links="pickLinks(pageData.links)"
      :ui="{
        title: 'text-4xl sm:text-5xl lg:text-6xl',
        description: 'max-w-2xl mx-auto text-pretty'
      }"
    >
      <template #headline>
        <UBadge :label="`Last run ${formattedDate}`" variant="subtle" class="rounded-full" />
      </template>
    </UPageHero>

    <UPageBody class="mt-0">
      <UContainer class="max-w-6xl flex flex-col gap-16 sm:gap-24">
        <UPageGrid class="grid-cols-2 lg:grid-cols-4 gap-4 sm:gap-8 sm:-mt-8">
          <UPageCard
            v-for="stat in stats"
            :key="stat.icon"
            :icon="stat.icon"
            :title="stat.title"
            :description="stat.description"
            variant="soft"
            :ui="{ title: 'text-xl sm:text-2xl font-semibold', description: 'text-sm sm:text-[15px]' }"
          />
        </UPageGrid>

        <section class="flex flex-col gap-6">
          <div class="flex flex-col lg:flex-row lg:items-end justify-between gap-4">
            <div class="flex flex-col gap-2 max-w-xl">
              <p class="text-primary font-semibold">
                {{ pageData.leaderboard.headline }}
              </p>
              <h2 class="text-3xl text-highlighted">
                {{ pageData.leaderboard.title }}
              </h2>
              <p class="text-muted text-pretty">
                {{ pageData.leaderboard.description }}
              </p>
            </div>

            <div class="flex flex-wrap items-center gap-2">
              <UTabs
                v-model="selectedCategory"
                :items="categoryItems"
                :content="false"
                color="neutral"
                size="xs"
                :ui="{
                  indicator: 'bg-default',
                  trigger: 'data-[state=active]:text-highlighted in-[[data-slot=list]:not(:has([data-slot=indicator]))]:data-[state=active]:before:bg-default'
                }"
              />

              <USelectMenu
                v-model="selectedAgents"
                :items="agents"
                multiple
                placeholder="All Agents"
                color="neutral"
                variant="soft"
                class="w-44 group"
                :ui="{
                  placeholder: 'text-highlighted',
                  trailingIcon: 'group-data-[state=open]:rotate-180 transition-transform duration-200'
                }"
              />
            </div>
          </div>

          <UTable
            v-model:expanded="expanded"
            :data="filteredResults"
            :columns="columns"
            :meta="tableMeta"
            :ui="{
              thead: '[&>tr]:bg-elevated/50 border-b border-default',
              tfoot: '[&>tr]:bg-elevated/50 border-t border-default',
              tr: 'peer peer-data-[expanded=true]:[&>td]:p-4! group transition-[background-color,opacity] cursor-default',
              td: 'py-2.5'
            }"
            class="flex-1 border border-default rounded-lg"
            @select="onSelect"
            @hover="onHover"
          >
            <template #expanded="{ row }">
              <UTable
                :data="row.original.evals"
                :columns="evalColumns"
                :ui="{
                  thead: '[&>tr]:bg-elevated/50 border-b border-default',
                  tr: 'py-2.5',
                  td: 'py-2.5'
                }"
                class="flex-1 border border-default rounded-lg"
              />
            </template>
          </UTable>

          <div v-if="previousCount" class="flex justify-center">
            <UButton
              :label="showPrevious ? 'Hide previous models' : `Show ${previousCount} previous models`"
              trailing-icon="i-lucide-chevron-down"
              color="neutral"
              variant="soft"
              :ui="{ trailingIcon: ['transition-transform duration-200', showPrevious && 'rotate-180'] }"
              @click="showPrevious = !showPrevious"
            />
          </div>
        </section>

        <section v-if="costPoints.length" class="flex flex-col gap-6">
          <div class="flex flex-col gap-2 max-w-xl">
            <p class="text-primary font-semibold">
              {{ pageData.cost.headline }}
            </p>
            <h2 class="text-3xl text-highlighted">
              {{ pageData.cost.title }}
            </h2>
            <p class="text-muted text-pretty">
              {{ pageData.cost.description }}
            </p>
          </div>

          <LazyEvalsCostChart
            v-model:hovered-model="hoveredModel"
            :points="costPoints"
            hydrate-on-visible
          />
        </section>

        <section v-if="families.length" class="flex flex-col gap-6">
          <div class="flex flex-col gap-2 max-w-2xl">
            <p class="text-primary font-semibold">
              {{ pageData.progress.headline }}
            </p>
            <h2 class="text-3xl text-highlighted">
              {{ pageData.progress.title }}
            </h2>
            <p class="text-muted text-pretty">
              {{ pageData.progress.description }}
            </p>
          </div>

          <UPageGrid>
            <div
              v-for="family in families"
              :key="family.name"
              class="rounded-lg bg-elevated/50 ring ring-default px-6 py-5 flex flex-col gap-4"
            >
              <div class="flex items-start justify-between gap-3">
                <div class="flex flex-col gap-0.5">
                  <span class="font-medium text-highlighted">{{ family.name }}</span>
                  <span class="text-sm text-muted tabular-nums">{{ family.range }}</span>
                </div>
                <span class="text-xl font-semibold tabular-nums" :class="family.diff > 0 ? 'text-primary' : 'text-muted'">{{ family.delta }}</span>
              </div>

              <LazyEvalsFamilyChart
                :name="family.name"
                :generations="family.generations"
                :min-y="family.minY"
                hydrate-on-visible
              />
            </div>
          </UPageGrid>
        </section>

        <section class="flex flex-col gap-6">
          <div class="flex flex-col gap-2 max-w-xl">
            <p class="text-primary font-semibold">
              {{ pageData.matrix.headline }}
            </p>
            <h2 class="text-3xl text-highlighted">
              {{ pageData.matrix.title }}
            </h2>
            <p class="text-muted text-pretty">
              {{ pageData.matrix.description }}
            </p>
          </div>

          <LazyEvalsMatrix
            v-model:hovered-model="hoveredModel"
            :rows="filteredResults"
            hydrate-on-visible
          />
        </section>

        <section v-if="hardestEvals.length" class="flex flex-col gap-6">
          <div class="flex flex-col gap-2 max-w-xl">
            <p class="text-primary font-semibold">
              {{ pageData.hardest.headline }}
            </p>
            <h2 class="text-3xl text-highlighted">
              {{ pageData.hardest.title }}
            </h2>
            <p class="text-muted text-pretty">
              {{ pageData.hardest.description }}
            </p>
          </div>

          <UPageGrid>
            <div
              v-for="item in hardestEvals"
              :key="item.path"
              class="rounded-lg bg-elevated/50 ring ring-default p-5 flex flex-col gap-3.5"
            >
              <div class="flex items-center justify-between gap-3">
                <UBadge :label="item.category" color="neutral" variant="soft" />
                <span class="text-sm text-muted">Missed by <span class="font-semibold text-highlighted">{{ item.models.length }} of {{ currentResults.length }}</span></span>
              </div>
              <span class="font-mono text-sm text-highlighted">{{ item.path }}</span>
              <div class="flex gap-1" aria-hidden="true">
                <span
                  v-for="n in currentResults.length"
                  :key="n"
                  class="size-2 rounded-full"
                  :class="n <= item.models.length ? 'bg-inverted' : 'bg-accented'"
                />
              </div>
              <p class="text-sm text-muted text-pretty">
                {{ item.models.join(', ') }}
              </p>
              <ULink
                v-if="item.docs"
                :to="item.docs.to"
                class="mt-auto text-sm font-medium text-primary hover:text-primary/75 inline-flex items-center gap-1"
              >
                {{ item.docs.label }}
                <UIcon name="i-lucide-arrow-right" class="size-4" />
              </ULink>
            </div>
          </UPageGrid>
        </section>

        <section id="scoring" class="flex flex-col gap-6 scroll-mt-24">
          <div class="flex flex-col gap-2">
            <p class="text-primary font-semibold">
              {{ pageData.scoring.headline }}
            </p>
            <h2 class="text-3xl text-highlighted">
              {{ pageData.scoring.title }}
            </h2>
          </div>

          <UPageGrid class="lg:grid-cols-4">
            <UPageCard
              v-for="item in pageData.scoring.items"
              :key="item.title"
              :icon="item.icon"
              :title="item.title"
              :description="item.description"
              variant="subtle"
            />
          </UPageGrid>
        </section>
      </UContainer>
    </UPageBody>
  </UPage>
</template>
