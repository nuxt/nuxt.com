<script setup lang="ts">
import { defineChart, dot, text } from '@tanstack/charts'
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
  </div>
</template>
