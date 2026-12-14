<script setup lang="ts">
withDefaults(defineProps<{
  title: string
  description?: string
  to?: string
  link?: string
  stage?: string
  copy?: 'top' | 'side'
}>(), {
  description: undefined,
  to: undefined,
  link: undefined,
  stage: undefined,
  copy: 'top'
})
</script>

<template>
  <article
    class="relative grid min-w-0 gap-4 sm:gap-7"
    :class="copy === 'side' ? 'items-center lg:grid-cols-[300px_minmax(0,1fr)] lg:gap-12' : 'lg:row-span-2 lg:grid-rows-subgrid'"
  >
    <div class="flex flex-wrap items-baseline justify-between gap-x-4 gap-y-2 self-start" :class="copy === 'side' && 'max-w-prose lg:self-center'">
      <h3 class="font-heading text-[22px]/[1.2] font-medium tracking-[-0.02em] text-balance text-highlighted">
        {{ title }}
      </h3>
      <p v-if="description || $slots.description" class="w-full text-[15px]/[1.55] text-pretty text-muted" :class="copy === 'top' && 'sm:order-last'">
        <slot name="description">
          {{ description }}
        </slot>
      </p>
      <NuxtLink
        v-if="to && link"
        :to="to"
        class="group inline-flex items-center gap-1.5 text-sm font-medium text-default transition-colors hover:text-primary max-sm:-my-2 max-sm:min-h-11"
        :class="copy === 'side' && 'sm:mt-1'"
      >
        {{ link }}
        <UIcon name="i-lucide-arrow-right" class="size-3.5 transition-transform group-hover:translate-x-0.5" />
      </NuxtLink>
    </div>
    <div class="relative min-w-0" :class="stage">
      <slot />
      <slot name="footer" />
    </div>
  </article>
</template>
