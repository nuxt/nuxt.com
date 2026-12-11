<script setup lang="ts">
defineProps<{
  path: string
  category: string
  // Current models that missed it, out of `total`
  models: string[]
  total: number
  docs?: { label: string, to: string }
}>()
</script>

<template>
  <div class="rounded-lg bg-elevated/50 ring ring-default p-5 flex flex-col gap-3.5">
    <div class="flex items-center justify-between gap-3">
      <UBadge :label="category" color="neutral" variant="soft" />
      <span class="text-sm text-muted">Missed by <span class="font-semibold text-highlighted">{{ models.length }} of {{ total }}</span></span>
    </div>
    <span class="font-mono text-sm text-highlighted">{{ path }}</span>
    <div class="flex gap-1" aria-hidden="true">
      <span
        v-for="n in total"
        :key="n"
        class="size-2 rounded-full"
        :class="n <= models.length ? 'bg-inverted' : 'bg-accented'"
      />
    </div>
    <p class="text-sm text-muted text-pretty">
      {{ models.join(', ') }}
    </p>
    <ULink
      v-if="docs"
      :to="docs.to"
      class="mt-auto text-sm font-medium text-primary hover:text-primary/75 inline-flex items-center gap-1"
    >
      {{ docs.label }}
      <UIcon name="i-lucide-arrow-right" class="size-4" />
    </ULink>
  </div>
</template>
