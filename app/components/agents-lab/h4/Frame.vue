<script setup lang="ts">
// An open scene: a hairline, a stage sized to its illustration, then the copy.
// The stage height is set per scene so there is no leftover space between the two.
withDefaults(defineProps<{
  title: string
  description?: string
  to?: string
  link?: string
  stage?: string
  copy?: 'bottom' | 'side'
}>(), {
  description: undefined,
  to: undefined,
  link: undefined,
  stage: 'h-[300px]',
  copy: 'bottom'
})
</script>

<template>
  <article
    class="group/frame relative border-t border-(--hair)"
    :class="copy === 'side' ? 'lg:grid lg:grid-cols-[300px_minmax(0,1fr)] lg:gap-12' : ''"
  >
    <div class="relative" :class="[stage, copy === 'side' ? 'lg:order-2' : '']">
      <slot />
    </div>

    <div class="mt-8 max-w-[420px]" :class="copy === 'side' ? 'lg:order-1 lg:mt-0 lg:self-end' : ''">
      <h3 class="font-heading text-[20px]/[1.25] font-medium tracking-[-0.015em] text-highlighted">
        {{ title }}
      </h3>
      <p v-if="description || $slots.description" class="mt-2 text-[15px]/[1.55] text-pretty text-muted">
        <slot name="description">
          {{ description }}
        </slot>
      </p>
      <NuxtLink
        v-if="to && link"
        :to="to"
        class="mt-3 inline-flex items-center gap-1.5 text-[14px] font-medium text-highlighted transition-colors hover:text-primary"
      >
        {{ link }}
        <UIcon name="i-lucide-arrow-right" class="size-3.5 transition-transform group-hover/frame:translate-x-0.5" />
      </NuxtLink>
      <slot name="footer" />
    </div>
  </article>
</template>
