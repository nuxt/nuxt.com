<script setup lang="ts">
defineProps<{
  headline: string
  title: string
  description?: string
}>()

defineSlots<{
  default(): unknown
  actions?(): unknown
}>()
</script>

<template>
  <section class="flex flex-col gap-6">
    <div class="flex flex-col lg:flex-row lg:items-end justify-between gap-4">
      <div class="flex flex-col gap-2 max-w-2xl min-w-0">
        <p class="text-primary font-semibold">
          {{ headline }}
        </p>
        <h2 class="text-3xl text-highlighted">
          {{ title }}
        </h2>
        <p v-if="description" class="text-muted text-pretty">
          {{ description }}
        </p>
      </div>

      <div v-if="$slots.actions" class="flex flex-wrap lg:flex-nowrap lg:shrink-0 items-center gap-2">
        <slot name="actions" />
      </div>
    </div>

    <slot />
  </section>
</template>
