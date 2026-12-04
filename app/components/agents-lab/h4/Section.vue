<script setup lang="ts">
withDefaults(defineProps<{
  id: string
  label?: string
  title: string
  lede?: string
  badge?: string
  leftLabel?: string
  rightLabel?: string
  pair?: boolean
  headless?: boolean
}>(), {
  label: undefined,
  lede: undefined,
  badge: undefined,
  leftLabel: 'You see',
  rightLabel: 'The agent reads',
  pair: true,
  headless: false
})
</script>

<template>
  <section :id="id" class="relative scroll-mt-24" :class="headless ? '' : 'py-14 lg:py-16'">
    <div v-if="label && !headless" class="mb-6 flex lg:mb-8 lg:justify-center">
      <AgentsLabH4Tag :label="label" :extra="badge" class="relative z-10">
        <AgentsLabH4Scramble :text="label" />
      </AgentsLabH4Tag>
    </div>

    <header v-if="!headless" class="relative z-10 flex flex-col gap-4 lg:mx-auto lg:w-fit lg:max-w-full lg:items-center lg:bg-default lg:px-8 lg:py-2 lg:text-center">
      <h2 class="max-w-full font-heading text-[28px]/[1.15] font-medium tracking-[-0.02em] text-balance text-highlighted lg:text-4xl/[1.15]">
        <slot name="title">
          {{ title }}
        </slot>
      </h2>
      <p v-if="lede || $slots.lede" class="lede max-w-[52ch] text-lg/[1.6] text-pretty text-muted">
        <slot name="lede">
          {{ lede }}
        </slot>
      </p>
    </header>

    <div v-if="pair" class="relative mt-10 grid lg:mt-12 lg:grid-cols-2 lg:items-start">
      <div class="min-w-0 lg:sticky lg:top-24 lg:self-start lg:pr-12">
        <p class="col-label lg:text-right">
          {{ leftLabel }}
        </p>
        <slot name="left" />
      </div>
      <div class="min-w-0 border-default max-lg:mt-10 max-lg:border-t max-lg:pt-10 lg:sticky lg:top-24 lg:self-start lg:pl-12">
        <p class="col-label">
          {{ rightLabel }}
        </p>
        <slot name="right" />
      </div>
    </div>

    <div v-else-if="$slots.default" :class="headless ? '' : 'mt-12 lg:mt-16'">
      <slot />
    </div>

    <div v-if="$slots.below" class="mt-12 lg:mt-16">
      <slot name="below" />
    </div>
  </section>
</template>

<style scoped>
.col-label {
  margin-bottom: 24px;
  font-family: var(--font-mono, ui-monospace, monospace);
  font-size: 11px;
  line-height: 1.4;
  letter-spacing: 0.08em;
  text-transform: uppercase;
  color: var(--ui-text-dimmed);
}

.lede :slotted(code) {
  font-family: var(--font-mono, ui-monospace, monospace);
  font-size: 0.86em;
  padding: 0.1em 0.4em;
  border-radius: 6px;
  border: 1px solid var(--ui-border);
  background: var(--ui-bg-muted);
  color: var(--ui-text-highlighted);
}
</style>
