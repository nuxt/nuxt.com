<script setup lang="ts">
// Left-aligned part heading: a statement, its muted continuation, and an index on the right.
defineProps<{
  id: string
  index: string
  title: string
  sub: string
}>()
</script>

<template>
  <header :id="id" class="scroll-mt-24 pt-20 pb-10 lg:pt-24 lg:pb-12">
    <div class="flex items-center gap-3 border-t border-default pt-5 font-mono text-[11px]/none tracking-[0.08em] text-dimmed uppercase">
      <span class="text-primary">{{ index }}</span>
      <span>{{ id }}</span>
    </div>
    <h2 class="mt-8 max-w-[24ch] font-heading text-[36px]/[1.05] font-medium tracking-[-0.035em] text-balance text-highlighted sm:text-[48px]/[1.04] lg:text-[56px]/[1.02]">
      {{ title }}
      <span class="text-dimmed">{{ sub }}</span>
    </h2>
  </header>
</template>
