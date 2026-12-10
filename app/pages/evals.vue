<script setup lang="ts">
import { h, nextTick, resolveComponent, useTemplateRef } from 'vue'
import type { TableColumn, TableRow, TabsItem } from '@nuxt/ui'
import { defineChart, dot, lineY, ruleY, text } from '@tanstack/charts'
import { decorative } from '@tanstack/charts/mark/decorative'
import { scaleLinear } from '@tanstack/charts/scales/linear'
import { scalePoint } from '@tanstack/charts/scales/point'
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
    evalPath: string
    timestamp: string
    firstRunSuccess?: boolean
    passedRuns?: number
    totalRuns?: number
    passRate?: number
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
  avgPassRate?: number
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
  if (!rawData?.metadata?.experiments) return map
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
  if (!rawData?.results) return []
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
const CATEGORIES = ['Nuxt', 'Nuxt UI', 'Nuxt Content']

function getEvalCategory(evalPath: string): string {
  if (evalPath.startsWith('nuxt-ui-')) return 'Nuxt UI'
  if (evalPath.startsWith('nuxt-content-')) return 'Nuxt Content'
  return 'Nuxt'
}

// Every eval the current models run, in category order
const currentEvalPaths = computed(() => {
  const paths = [...new Set(currentResults.value.flatMap(r => r.evals.map(e => e.evalPath)))].sort()
  return CATEGORIES.flatMap(category => paths.filter(path => getEvalCategory(path) === category))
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
  ...CATEGORIES.filter(category => categoryCounts.value[category]).map(category => ({ label: category, value: category }))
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
  if (!rawData?.metadata?.exportedAt) return ''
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

function hoverClass(model: string, active: string, dimmed: string) {
  if (!hoveredModel.value) return ''
  return hoveredModel.value === model ? active : dimmed
}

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
    header: headerWithInfo('Avg Time', 'Mean time per eval.'),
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
    header: headerWithInfo('Avg List Cost', 'Mean cost per eval at public list prices. A guide, not a bill.'),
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
  description: CATEGORIES.filter(c => categoryCounts.value[c]).map(c => `${categoryCounts.value[c]} ${c}`).join(', ')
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

// Cost chart: first-try rate against mean list cost. Cost is plotted as log10 on a linear scale,
// so equal steps on the axis are equal ratios of cost.
const costPoints = computed(() => filteredResults.value
  .filter(r => r.avgCost != null && r.avgCost > 0 && r.passAt1 != null)
  .map(r => ({ model: r.model, cost: r.avgCost!, logCost: Math.log10(r.avgCost!), rate: r.passAt1! * 100 }))
  .sort((a, b) => a.logCost - b.logCost))

const costChart = computed(() => {
  const points = costPoints.value
  if (!points.length) return null

  const minX = Math.min(...points.map(p => p.logCost)) - 0.1
  const maxX = Math.max(...points.map(p => p.logCost)) + 0.1
  const minY = Math.max(0, Math.floor((Math.min(...points.map(p => p.rate)) - 5) / 10) * 10)
  const xTicks = [0.01, 0.02, 0.05, 0.1, 0.25, 0.5, 1, 2, 5, 10].map(Math.log10).filter(v => v >= minX && v <= maxX)

  // Put a label below its dot when it would collide with the previous label
  const labels = points.map(p => ({ ...p, below: false }))
  labels.forEach((label, i) => {
    const prev = labels[i - 1]
    if (prev && label.logCost - prev.logCost < (maxX - minX) / 8 && Math.abs(label.rate - prev.rate) < (100 - minY) / 12) {
      label.below = !prev.below
    }
  })

  const hovered = hoveredModel.value
  const highlighted = points.filter(p => p.model === hovered)

  return defineChart({
    marks: [
      dot(points, { x: 'logCost', y: 'rate', key: 'model', r: 5, fill: 'var(--ui-primary)', fillOpacity: hovered ? 0.3 : 1 }),
      dot(highlighted, { x: 'logCost', y: 'rate', key: 'model', r: 7, fill: 'var(--ui-primary)', stroke: 'var(--ui-bg)', strokeWidth: 2 }),
      decorative(text(labels, {
        x: 'logCost',
        y: 'rate',
        key: 'model',
        text: 'model',
        dy: d => d.below ? 14 : -14,
        fontSize: 11,
        fill: d => !hovered ? 'var(--ui-text-toned)' : d.model === hovered ? 'var(--ui-text-highlighted)' : 'var(--ui-text-dimmed)'
      }))
    ],
    scales: {
      x: {
        scale: scaleLinear().domain([minX, maxX]),
        axis: { label: 'Mean list cost per eval', ticks: { values: xTicks, format: v => formatTick(10 ** v) } }
      },
      y: {
        scale: scaleLinear().domain([minY, 100]),
        grid: true,
        axis: { label: 'First try', ticks: { format: v => `${v}%` } }
      }
    },
    focus: 'nearest'
  })
})

function formatTick(cost: number): string {
  return `$${cost < 0.1 ? cost.toFixed(2) : Number(cost.toPrecision(2))}`
}

// The chart re-renders when another view sets the hovered model and then reports no focus,
// so it only clears a highlight it set itself
let costChartFocused = false
function onCostFocus(point: { datum: unknown } | null) {
  const model = (point?.datum as { model?: string } | undefined)?.model
  if (model) {
    hoveredModel.value = model
    costChartFocused = true
  } else if (costChartFocused) {
    hoveredModel.value = null
    costChartFocused = false
  }
}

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
      range: `${first}% → ${last}%`,
      diff,
      delta: `${diff > 0 ? '+' : diff < 0 ? '−' : '±'}${Math.abs(diff)} pts`,
      definition: defineChart({
        marks: [
          ruleY([100], { stroke: 'var(--ui-border-accented)', strokeDasharray: '3 3' }),
          lineY(generations, { x: 'version', y: 'rate', key: 'model', stroke: 'var(--ui-primary)', strokeWidth: 2, points: true })
        ],
        scales: {
          x: { scale: () => scalePoint<string>().padding(0.15), axis: { ticks: { size: 0 } } },
          y: { scale: scaleLinear().domain([minY, 100]), axis: false }
        },
        focus: 'nearest-x',
        maxFocusDistance: Number.POSITIVE_INFINITY
      })
    }
  }).sort((a, b) => b.diff - a.diff)
})

// Eval matrix: every shown model against every eval, grouped by category
const matrix = computed(() => {
  const rows = filteredResults.value
  const paths = [...new Set(rows.flatMap(r => r.evals.map(e => e.evalPath)))].sort()
  const groups = CATEGORIES
    .map(category => ({ category, paths: paths.filter(path => getEvalCategory(path) === category) }))
    .filter(group => group.paths.length)

  // Column where each group starts, for keyboard navigation across groups
  const offsets = groups.map((_, i) => groups.slice(0, i).reduce((sum, group) => sum + group.paths.length, 0))

  return {
    groups,
    offsets,
    columns: paths.length,
    rows: rows.map((row) => {
      const byPath = Object.fromEntries(row.evals.map(e => [e.evalPath, e]))
      const cells = groups.map(group => group.paths.map((path) => {
        const e = byPath[path]
        if (!e || e.notAvailable) return { path, state: 'na' as const }
        return { path, state: e.result.success ? 'pass' as const : 'miss' as const }
      }))
      return {
        model: row.model,
        groups: cells
      }
    }),
    totals: groups.map(group => group.paths.map(path => rows.filter(r => r.evals.some(e => e.evalPath === path && !e.result.success && !e.notAvailable)).length))
  }
})

// Squares are 20px with a 4px gap; a small group keeps room for its label
function groupWidth(count: number): string {
  return `${Math.max(count, 4) * 24 - 4}px`
}

const cellClass = {
  pass: 'bg-primary/70',
  miss: 'ring-[1.5px] ring-inset ring-accented',
  na: 'bg-elevated'
}

const cellLabel = {
  pass: 'passed',
  miss: 'missed all 4 attempts',
  na: 'not run'
}

// The matrix is one tab stop; arrow keys move between squares, and the focused or hovered
// square's eval and result show under it
const matrixGrid = useTemplateRef<HTMLElement>('matrixGrid')
const activeCell = ref({ row: 0, col: 0 })
type InspectedCell = { model: string, path: string, state: keyof typeof cellLabel }
// Pointer and keyboard are tracked apart, so the pointer leaving doesn't drop a focused square
const pointerCell = ref<InspectedCell | null>(null)
const focusedCell = ref<InspectedCell | null>(null)
const inspectedCell = computed(() => pointerCell.value ?? focusedCell.value)

function isActiveCell(row: number, col: number) {
  const rows = matrix.value.rows.length
  const cols = matrix.value.columns
  return row === Math.min(activeCell.value.row, rows - 1) && col === Math.min(activeCell.value.col, cols - 1)
}

function onMatrixKeydown(event: KeyboardEvent) {
  const moves: Record<string, [number, number]> = { ArrowRight: [0, 1], ArrowLeft: [0, -1], ArrowDown: [1, 0], ArrowUp: [-1, 0] }
  const { row, col } = activeCell.value
  let next: { row: number, col: number } | undefined
  if (moves[event.key]) {
    const [dRow, dCol] = moves[event.key]!
    next = { row: row + dRow, col: col + dCol }
  } else if (event.key === 'Home') {
    next = { row, col: 0 }
  } else if (event.key === 'End') {
    next = { row, col: matrix.value.columns - 1 }
  }
  if (!next) return
  event.preventDefault()
  next.row = Math.max(0, Math.min(next.row, matrix.value.rows.length - 1))
  next.col = Math.max(0, Math.min(next.col, matrix.value.columns - 1))
  activeCell.value = next
  nextTick(() => matrixGrid.value?.querySelector<HTMLElement>(`[data-cell="${next.row}-${next.col}"]`)?.focus())
}

function onCellFocus(row: number, col: number, model: string, cell: { path: string, state: keyof typeof cellLabel }) {
  activeCell.value = { row, col }
  hoveredModel.value = model
  focusedCell.value = { model, ...cell }
  // Arrow keys win over a pointer resting on another square until the pointer moves again
  pointerCell.value = null
}

function onCellBlur() {
  hoveredModel.value = null
  focusedCell.value = null
}

function onMatrixRowLeave() {
  pointerCell.value = null
  hoveredModel.value = focusedCell.value?.model ?? null
}

// Hardest evals: missed by at least two current models
const hardestEvals = computed(() => Object.entries(misses.value)
  .filter(([, models]) => models.length > 1)
  .sort(([a, am], [b, bm]) => bm.length - am.length || a.localeCompare(b))
  .slice(0, 6)
  .map(([path, models]) => ({ path, models, category: getEvalCategory(path), docs: docsLinks.value[path] })))

const scoring = [{
  icon: 'i-lucide-refresh-cw',
  title: 'Success rate',
  description: 'An eval passes if any of 4 attempts passes. One a model hasn\'t run yet counts as failed.'
}, {
  icon: 'i-lucide-target',
  title: 'First try',
  description: 'Share of evals passed on the first attempt, with its 95% confidence interval. It breaks ties between equal success rates.'
}, {
  icon: 'i-lucide-coins',
  title: 'Time and list cost',
  description: 'Means per eval. Cost uses public list prices, so it\'s a guide, not a bill.'
}, {
  icon: 'i-lucide-history',
  title: 'Previous models',
  description: 'Kept for reference with their last results and run date. Show them under the leaderboard.'
}]
</script>

<template>
  <UPage v-if="pageData && rawData">
    <UPageHero
      :title="pageData.title"
      :description="pageData.description"
      :ui="{
        title: 'text-4xl sm:text-5xl lg:text-6xl',
        description: 'max-w-2xl mx-auto text-pretty'
      }"
    >
      <template #headline>
        <UBadge :label="`Last run ${formattedDate}`" variant="subtle" class="rounded-full" />
      </template>

      <template #links>
        <UButton
          :to="pageData.githubUrl"
          icon="i-simple-icons-github"
          label="View on GitHub"
          target="_blank"
          color="neutral"
          size="lg"
        />
        <UButton
          to="#scoring"
          label="How scoring works"
          color="neutral"
          variant="outline"
          size="lg"
        />
      </template>
    </UPageHero>

    <UPageBody class="mt-0">
      <UContainer class="max-w-6xl flex flex-col gap-24">
        <UPageGrid class="lg:grid-cols-4 -mt-8">
          <UPageCard
            v-for="stat in stats"
            :key="stat.icon"
            :icon="stat.icon"
            :title="stat.title"
            :description="stat.description"
            variant="subtle"
            :ui="{ title: 'text-2xl font-semibold' }"
          />
        </UPageGrid>

        <section class="flex flex-col gap-6">
          <div class="flex flex-col lg:flex-row lg:items-end justify-between gap-4">
            <div class="flex flex-col gap-2 max-w-xl">
              <p class="text-primary font-semibold">
                Leaderboard
              </p>
              <h2 class="text-3xl text-highlighted">
                Agent performance
              </h2>
              <p class="text-muted text-pretty">
                Ranked by success rate, then first-try rate, then the cheaper model. Expand a row for per-eval results.
              </p>
            </div>

            <div class="flex flex-wrap items-center gap-2">
              <UTabs
                v-model="selectedCategory"
                :items="categoryItems"
                :content="false"
              />

              <USelectMenu
                v-model="selectedAgents"
                :items="agents"
                multiple
                placeholder="All Agents"
                color="neutral"
                variant="soft"
                size="lg"
                class="w-44 h-10 group"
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

          <div class="flex flex-col items-center gap-3">
            <UButton
              v-if="previousCount"
              :label="showPrevious ? 'Hide previous models' : `Show ${previousCount} previous models`"
              trailing-icon="i-lucide-chevron-down"
              color="neutral"
              variant="outline"
              :ui="{ trailingIcon: ['transition-transform duration-200', showPrevious && 'rotate-180'] }"
              @click="showPrevious = !showPrevious"
            />
            <p class="text-sm text-muted">
              Fastest and cheapest in <span class="text-primary">green</span>.
            </p>
          </div>
        </section>

        <section v-if="costChart" class="flex flex-col gap-6">
          <div class="flex flex-col gap-2 max-w-xl">
            <p class="text-primary font-semibold">
              Cost vs. accuracy
            </p>
            <h2 class="text-3xl text-highlighted">
              What a first try costs
            </h2>
            <p class="text-muted text-pretty">
              First-try rate against mean list cost per eval, on a log scale. Up and to the left is better.
            </p>
          </div>

          <div class="rounded-lg bg-elevated/50 ring ring-default p-4 sm:p-6 overflow-x-auto">
            <UChart
              :definition="costChart"
              :height="380"
              aria-label="First-try rate against mean list cost per eval"
              class="min-w-2xl"
              @focus-change="onCostFocus"
            >
              <template #tooltip="{ primaryPoint }">
                <p class="font-medium text-highlighted">
                  {{ primaryPoint.datum.model }}
                </p>
                <p class="flex justify-between gap-4 text-muted">
                  First try <span class="font-medium text-highlighted tabular-nums">{{ Math.round(primaryPoint.datum.rate) }}%</span>
                </p>
                <p class="flex justify-between gap-4 text-muted">
                  List cost <span class="font-medium text-highlighted tabular-nums">{{ formatCost(primaryPoint.datum.cost) }}</span>
                </p>
              </template>
            </UChart>
          </div>
        </section>

        <section v-if="families.length" class="flex flex-col gap-6">
          <div class="flex flex-col gap-2 max-w-2xl">
            <p class="text-primary font-semibold">
              Progress
            </p>
            <h2 class="text-3xl text-highlighted">
              Generation over generation
            </h2>
            <p class="text-muted text-pretty">
              Success rate of every generation we measured in each model family, oldest to newest, sorted by how much it improved. The dashed line is 100%. Older generations may have run on fewer evals.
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

              <UChart
                :definition="family.definition"
                :height="120"
                :aria-label="`${family.name} success rate by generation`"
                class="-mx-2"
              >
                <template #tooltip="{ primaryPoint }">
                  <p class="flex justify-between gap-4 text-muted">
                    {{ primaryPoint.datum.model }} <span class="font-medium text-highlighted tabular-nums">{{ primaryPoint.datum.rate }}%</span>
                  </p>
                </template>
              </UChart>
            </div>
          </UPageGrid>
        </section>

        <section class="flex flex-col gap-6">
          <div class="flex flex-col gap-2 max-w-xl">
            <p class="text-primary font-semibold">
              Eval matrix
            </p>
            <h2 class="text-3xl text-highlighted">
              Every eval, every model
            </h2>
            <p class="text-muted text-pretty">
              Each square is one eval. Hover it, or tab in and use the arrow keys, to see which.
            </p>
          </div>

          <div class="rounded-lg bg-elevated/50 ring ring-default p-6 overflow-x-auto">
            <div class="flex flex-col gap-1 w-max">
              <div class="flex items-end gap-4 pb-2" aria-hidden="true">
                <span class="w-36 shrink-0" />
                <span
                  v-for="group in matrix.groups"
                  :key="group.category"
                  class="shrink-0 text-sm font-semibold text-highlighted border-b border-default pb-1.5 whitespace-nowrap"
                  :style="{ width: groupWidth(group.paths.length) }"
                >{{ group.category }}</span>
              </div>

              <div
                ref="matrixGrid"
                role="grid"
                aria-label="Eval results by model"
                class="flex flex-col gap-1"
                @keydown="onMatrixKeydown"
              >
                <div
                  v-for="(row, r) in matrix.rows"
                  :key="row.model"
                  role="row"
                  class="flex items-center gap-4 transition-opacity"
                  :class="hoverClass(row.model, '', 'opacity-40')"
                  @mouseenter="hoveredModel = row.model"
                  @mouseleave="onMatrixRowLeave"
                >
                  <span role="rowheader" class="w-36 shrink-0 text-sm truncate" :class="hoveredModel === row.model ? 'text-highlighted font-medium' : 'text-toned'">{{ row.model }}</span>
                  <div
                    v-for="(cells, i) in row.groups"
                    :key="i"
                    role="presentation"
                    class="flex gap-1 shrink-0"
                    :style="{ width: groupWidth(cells.length) }"
                  >
                    <span
                      v-for="(cell, j) in cells"
                      :key="cell.path"
                      role="gridcell"
                      :data-cell="`${r}-${matrix.offsets[i]! + j}`"
                      :tabindex="isActiveCell(r, matrix.offsets[i]! + j) ? 0 : -1"
                      :aria-label="`${row.model}, ${cell.path}: ${cellLabel[cell.state]}`"
                      class="size-5 rounded-sm shrink-0 focus-visible:outline-2 focus-visible:outline-offset-1 focus-visible:outline-primary"
                      :class="cellClass[cell.state]"
                      @mouseenter="pointerCell = { model: row.model, ...cell }"
                      @focus="onCellFocus(r, matrix.offsets[i]! + j, row.model, cell)"
                      @blur="onCellBlur"
                    />
                  </div>
                </div>
              </div>

              <div class="flex items-center gap-4 pt-2 mt-1 border-t border-default" aria-hidden="true">
                <span class="w-36 shrink-0 text-sm text-muted">Missed by</span>
                <div
                  v-for="(counts, i) in matrix.totals"
                  :key="i"
                  class="flex gap-1 shrink-0"
                  :style="{ width: groupWidth(counts.length) }"
                >
                  <span
                    v-for="(count, j) in counts"
                    :key="j"
                    class="w-5 shrink-0 text-center text-xs font-semibold text-highlighted"
                  >{{ count || '' }}</span>
                </div>
              </div>
            </div>

            <p class="h-5 mt-4 text-sm text-toned truncate" aria-hidden="true">
              <template v-if="inspectedCell">
                <span class="font-medium text-highlighted">{{ inspectedCell.model }}</span> · <span class="font-mono">{{ inspectedCell.path }}</span> · {{ cellLabel[inspectedCell.state] }}
              </template>
            </p>

            <div class="flex flex-wrap gap-5 mt-3 text-sm text-muted">
              <span class="inline-flex items-center gap-2"><span class="size-3 rounded-xs bg-primary/70" />Passed</span>
              <span class="inline-flex items-center gap-2"><span class="size-3 rounded-xs ring-[1.5px] ring-inset ring-accented" />Missed all 4 attempts</span>
              <span class="inline-flex items-center gap-2"><span class="size-3 rounded-xs bg-elevated" />Not run</span>
            </div>
          </div>
        </section>

        <section v-if="hardestEvals.length" class="flex flex-col gap-6">
          <div class="flex flex-col gap-2 max-w-xl">
            <p class="text-primary font-semibold">
              Hardest evals
            </p>
            <h2 class="text-3xl text-highlighted">
              Where agents still slip
            </h2>
            <p class="text-muted text-pretty">
              The tasks current models miss most, and the docs that cover them.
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
              Methodology
            </p>
            <h2 class="text-3xl text-highlighted">
              How scoring works
            </h2>
          </div>

          <UPageGrid class="lg:grid-cols-4">
            <UPageCard
              v-for="item in scoring"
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
