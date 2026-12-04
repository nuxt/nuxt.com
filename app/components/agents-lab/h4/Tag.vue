<script setup lang="ts">
// One pill for every label on the spine. Outer h-7 with a 1px border leaves 26px;
// the 20px icon disc sits 3px from every edge, so the two radii stay concentric.
defineProps<{
  label: string
  icon?: string
  tone?: 'neutral' | 'primary'
  extra?: string
}>()
</script>

<template>
  <span
    class="tag inline-flex h-7 shrink-0 items-center gap-2 rounded-full border bg-default font-mono text-[11px]/none whitespace-nowrap"
    :class="[
      icon ? 'ps-[3px] pe-3' : 'px-3',
      tone === 'primary' ? 'border-primary/30' : 'border-default'
    ]"
  >
    <span
      v-if="icon"
      class="grid size-5 place-items-center rounded-full bg-primary/10 text-primary"
    >
      <UIcon :name="icon" class="size-3" />
    </span>
    <span
      v-else
      aria-hidden="true"
      class="size-1.5 rounded-full"
      :class="tone === 'primary' ? 'bg-primary' : 'bg-(--ui-border-accented)'"
    />
    <span :class="tone === 'primary' ? 'text-primary' : 'text-muted'"><slot>{{ label }}</slot></span>
    <template v-if="extra">
      <span aria-hidden="true" class="h-3 w-px bg-(--ui-border)" />
      <span class="text-primary">{{ extra }}</span>
    </template>
  </span>
</template>

<style scoped>
.tag {
  box-shadow: 0 1px 2px rgb(0 0 0 / 0.05);
}

:global(.dark) .tag {
  box-shadow: inset 0 1px 0 rgb(255 255 255 / 0.04);
}
</style>
