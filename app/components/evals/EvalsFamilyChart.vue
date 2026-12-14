<script setup lang="ts">
import { defineChart, lineY, ruleY } from '@tanstack/charts'
import { scaleLinear } from '@tanstack/charts/scales/linear'
import { scalePoint } from '@tanstack/charts/scales/point'

export interface FamilyGeneration {
  version: string
  model: string
  // Success rate, in percent
  rate: number
}

const props = defineProps<{
  name: string
  generations: FamilyGeneration[]
  // Shared by every family so slopes compare across cards
  minY: number
}>()

const definition = computed(() => defineChart({
  marks: [
    ruleY([100], { stroke: 'var(--ui-border-accented)', strokeDasharray: '3 3' }),
    lineY(props.generations, { x: 'version', y: 'rate', key: 'model', stroke: 'var(--ui-primary)', strokeWidth: 2, points: true })
  ],
  scales: {
    x: { scale: () => scalePoint<string>().padding(0.15), axis: { ticks: { size: 0 } } },
    y: { scale: scaleLinear().domain([props.minY, 100]), axis: false }
  },
  focus: 'nearest-x',
  maxFocusDistance: Number.POSITIVE_INFINITY
}))
</script>

<template>
  <UChart
    :definition="definition"
    :height="120"
    :aria-label="`${name} success rate by generation`"
    class="-mx-2"
  >
    <template #tooltip="{ primaryPoint }">
      <p class="flex justify-between gap-4 text-muted">
        {{ primaryPoint.datum.model }} <span class="font-medium text-highlighted tabular-nums">{{ primaryPoint.datum.rate }}%</span>
      </p>
    </template>
  </UChart>
</template>
