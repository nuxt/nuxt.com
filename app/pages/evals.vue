<script setup lang="ts">
import type { TabsItem } from '@nuxt/ui'
import rawData from '~~/public/agent-results.json'

definePageMeta({
  heroBackground: 'opacity-70 -z-10'
})

// Types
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

// Linked hover: a model hovered in the table, the cost chart or the matrix lights up in all three
const hoveredModel = ref<string | null>(null)
// Lazy views only get the hover once hydrated, so hovering the table doesn't load them early
const costChartHydrated = ref(false)
const matrixHydrated = ref(false)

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

        <EvalsSection v-bind="pageData.leaderboard">
          <template #actions>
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
          </template>

          <EvalsLeaderboard v-model:hovered-model="hoveredModel" :rows="filteredResults" />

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
        </EvalsSection>

        <EvalsSection v-if="costPoints.length" v-bind="pageData.cost">
          <LazyEvalsCostChart
            :hovered-model="costChartHydrated ? hoveredModel : null"
            :points="costPoints"
            hydrate-on-visible
            @hydrated="costChartHydrated = true"
            @update:hovered-model="hoveredModel = $event"
          />
        </EvalsSection>

        <EvalsSection v-if="families.length" v-bind="pageData.progress">
          <UPageGrid>
            <EvalsFamilyCard v-for="family in families" :key="family.name" v-bind="family" />
          </UPageGrid>
        </EvalsSection>

        <EvalsSection v-bind="pageData.matrix">
          <LazyEvalsMatrix
            :hovered-model="matrixHydrated ? hoveredModel : null"
            :rows="filteredResults"
            hydrate-on-visible
            @hydrated="matrixHydrated = true"
            @update:hovered-model="hoveredModel = $event"
          />
        </EvalsSection>

        <EvalsSection v-if="hardestEvals.length" v-bind="pageData.hardest">
          <UPageGrid>
            <EvalsHardestCard
              v-for="item in hardestEvals"
              :key="item.path"
              v-bind="item"
              :total="currentResults.length"
            />
          </UPageGrid>
        </EvalsSection>

        <EvalsSection id="scoring" :title="pageData.scoring.title" class="scroll-mt-24">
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
        </EvalsSection>
      </UContainer>
    </UPageBody>
  </UPage>
</template>
