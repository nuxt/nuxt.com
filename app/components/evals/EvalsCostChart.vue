<script setup lang="ts">
import { defineChart, dot, lineY, text } from '@tanstack/charts'
import { decorative } from '@tanstack/charts/mark/decorative'
import { scaleLinear } from '@tanstack/charts/scales/linear'

export interface CostPoint {
  model: string
  cost: number
  // First-try rate, in percent
  rate: number
}

const props = defineProps<{
  points: CostPoint[]
}>()

const hoveredModel = defineModel<string | null>('hoveredModel', { default: null })

// Cost is plotted as log10 on a linear scale, so equal steps on the axis are equal ratios of cost
const definition = computed(() => {
  const points = props.points
    .map(p => ({ ...p, logCost: Math.log10(p.cost) }))
    .sort((a, b) => a.logCost - b.logCost)

  const minX = Math.min(...points.map(p => p.logCost)) - 0.1
  const maxX = Math.max(...points.map(p => p.logCost)) + 0.1
  const minY = Math.max(0, Math.floor((Math.min(...points.map(p => p.rate)) - 5) / 10) * 10)
  const xTicks = [0.01, 0.02, 0.05, 0.1, 0.25, 0.5, 1, 2, 5, 10].map(Math.log10).filter(v => v >= minX && v <= maxX)

  // Best value: no other model is both cheaper and more accurate. Walking up from the cheapest,
  // a model joins when it beats every cheaper one.
  const best = new Set<string>()
  let top = -1
  for (const p of points) {
    if (p.rate > top) {
      best.add(p.model)
      top = p.rate
    }
  }
  const frontier = points.filter(p => best.has(p.model))
  // A staircase through the best-value models. It stops at the last one, so it doesn't run
  // through costlier models that tie with it.
  const steps = frontier.flatMap((p, i) => i ? [{ x: p.logCost, y: frontier[i - 1]!.rate }, { x: p.logCost, y: p.rate }] : [{ x: p.logCost, y: p.rate }])

  const hovered = hoveredModel.value
  const highlighted = points.filter(p => p.model === hovered)
  const dimmed = hovered ? 0.3 : 1

  // Label a model only where its name fits, above or below its dot, best-value models first.
  // Sizes are estimated in data units for the narrowest plot, about 700 by 320 pixels, and labels
  // keep clear of every dot. The tooltip names the rest.
  const xPerPx = (maxX - minX) / 700
  const yPerPx = (100 - minY) / 320
  const placed = points.map(p => ({ x0: p.logCost - 6 * xPerPx, x1: p.logCost + 6 * xPerPx, y0: p.rate - 6 * yPerPx, y1: p.rate + 6 * yPerPx }))
  const labels: (typeof points[number] & { below: boolean })[] = []
  const candidates = [...frontier, ...points.filter(p => !best.has(p.model)).sort((a, b) => b.rate - a.rate)]
  for (const p of candidates) {
    const halfWidth = (p.model.length * 3.3 + 4) * xPerPx
    for (const below of [false, true]) {
      const y = p.rate + (below ? -14 : 14) * yPerPx
      const box = { x0: p.logCost - halfWidth, x1: p.logCost + halfWidth, y0: y - 7 * yPerPx, y1: y + 7 * yPerPx }
      if (!placed.some(o => box.x0 < o.x1 && box.x1 > o.x0 && box.y0 < o.y1 && box.y1 > o.y0)) {
        placed.push(box)
        labels.push({ ...p, below })
        break
      }
    }
  }
  // The hovered model is always named, on top of the others
  if (hovered && !labels.some(l => l.model === hovered)) {
    labels.push(...highlighted.map(p => ({ ...p, below: false })))
  }

  return defineChart({
    marks: [
      decorative(lineY(steps, { x: 'x', y: 'y', stroke: 'var(--ui-primary)', strokeOpacity: 0.6, strokeWidth: 1.5, strokeDasharray: '4 4' })),
      dot(points.filter(p => !best.has(p.model)), { x: 'logCost', y: 'rate', key: 'model', r: 4.5, fill: 'var(--ui-bg)', stroke: 'var(--ui-text-muted)', strokeWidth: 1.5, strokeOpacity: dimmed }),
      decorative(dot(frontier, { x: 'logCost', y: 'rate', key: 'model', r: 11, fill: 'var(--ui-primary)', fillOpacity: hovered ? 0.05 : 0.15 })),
      dot(frontier, { x: 'logCost', y: 'rate', key: 'model', r: 5.5, fill: 'var(--ui-primary)', fillOpacity: dimmed }),
      dot(highlighted, { x: 'logCost', y: 'rate', key: 'model', r: 7, fill: best.has(hovered!) ? 'var(--ui-primary)' : 'var(--ui-text-highlighted)', stroke: 'var(--ui-bg)', strokeWidth: 2 }),
      decorative(text(labels, {
        x: 'logCost',
        y: 'rate',
        key: 'model',
        text: 'model',
        dy: d => d.below ? 14 : -14,
        fontSize: 11,
        fill: d => hovered ? (d.model === hovered ? 'var(--ui-text-highlighted)' : 'var(--ui-text-dimmed)') : best.has(d.model) ? 'var(--ui-text-highlighted)' : 'var(--ui-text-muted)'
      }))
    ],
    scales: {
      x: {
        scale: scaleLinear().domain([minX, maxX]),
        axis: { label: 'Mean list cost per eval, log scale', ticks: { values: xTicks, format: v => formatTick(10 ** v) } }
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
let focused = false
function onFocusChange(point: { datum: unknown } | null) {
  const model = (point?.datum as { model?: string } | undefined)?.model
  if (model) {
    hoveredModel.value = model
    focused = true
  } else if (focused) {
    hoveredModel.value = null
    focused = false
  }
}
</script>

<template>
  <div class="rounded-lg bg-elevated/50 ring ring-default p-4 sm:p-6 overflow-x-auto">
    <UChart
      :definition="definition"
      :height="380"
      aria-label="First-try rate against mean list cost per eval"
      class="min-w-2xl"
      @focus-change="onFocusChange"
    >
      <template #tooltip="{ primaryPoint }">
        <p class="font-medium text-highlighted">
          {{ primaryPoint.datum.model }}
        </p>
        <p class="flex justify-between gap-4 text-muted">
          First try <span class="font-medium text-highlighted tabular-nums">{{ Math.round(primaryPoint.datum.rate) }}%</span>
        </p>
        <p class="flex justify-between gap-4 text-muted">
          List cost <span class="font-medium text-highlighted tabular-nums">${{ primaryPoint.datum.cost.toFixed(3) }}</span>
        </p>
      </template>
    </UChart>

    <div class="flex flex-wrap gap-5 mt-3 text-sm text-muted">
      <span class="inline-flex items-center gap-2"><span class="size-2.5 rounded-full bg-primary" />Best value: nothing is cheaper and more accurate</span>
      <span class="inline-flex items-center gap-2"><span class="size-2.5 rounded-full ring-[1.5px] ring-inset ring-(--ui-text-muted)" />Other models</span>
    </div>
  </div>
</template>
