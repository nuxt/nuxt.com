<script setup lang="ts">
defineProps<{
  title: string
  description?: string
  to?: string
  link?: string
}>()
</script>

<template>
  <article class="grid min-w-0 grid-cols-1 items-center gap-6 sm:gap-8 lg:gap-12">
    <div class="min-w-0">
      <h3 class="font-heading text-[26px]/[1.15] font-medium tracking-[-0.03em] text-balance text-highlighted lg:text-3xl xl:text-[32px]">
        {{ title }}
      </h3>
      <p v-if="description || $slots.description" class="mt-3 max-w-[50ch] text-[15px]/6 text-pretty text-toned sm:mt-4 lg:text-base/7">
        <slot name="description">
          {{ description }}
        </slot>
      </p>
      <slot name="footer" />
      <NuxtLink
        v-if="to && link"
        :to="to"
        class="group mt-2 -mb-2 inline-flex min-h-11 items-center gap-2 rounded-sm text-[15px] font-medium text-green-700 underline-offset-4 hover:underline focus-visible:outline-2 focus-visible:outline-offset-2 focus-visible:outline-primary dark:text-primary"
      >
        {{ link }}
        <UIcon :name="to.startsWith('https:') ? 'i-lucide-arrow-up-right' : 'i-lucide-arrow-right'" class="size-4 motion-safe:transition-transform motion-safe:group-hover:translate-x-0.5" />
      </NuxtLink>
    </div>
    <div class="min-w-0">
      <slot />
    </div>
  </article>
</template>
