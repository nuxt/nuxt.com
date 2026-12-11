<script setup lang="ts">
import type { FamilyGeneration } from './EvalsFamilyChart.vue'

defineProps<{
  name: string
  range: string
  delta: string
  diff: number
  generations: FamilyGeneration[]
  minY: number
}>()
</script>

<template>
  <div class="rounded-lg bg-elevated/50 ring ring-default px-6 py-5 flex flex-col gap-4">
    <div class="flex items-start justify-between gap-3">
      <div class="flex flex-col gap-0.5">
        <span class="font-medium text-highlighted">{{ name }}</span>
        <span class="text-sm text-muted tabular-nums">{{ range }}</span>
      </div>
      <span class="text-xl font-semibold tabular-nums" :class="diff > 0 ? 'text-primary' : 'text-muted'">{{ delta }}</span>
    </div>

    <LazyEvalsFamilyChart
      :name="name"
      :generations="generations"
      :min-y="minY"
      hydrate-on-visible
    />
  </div>
</template>
