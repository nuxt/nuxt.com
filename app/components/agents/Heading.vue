<script setup lang="ts">
defineProps<{
  id: string
  index: string
  title: string
  sub?: string
}>()
</script>

<template>
  <header :id="id" class="scroll-mt-24 mt-20 pb-10 lg:mt-24 lg:pb-12">
    <div class="flex items-center gap-3 border-t border-default pt-5 font-mono text-xs tracking-[0.08em] text-muted uppercase">
      <span class="text-green-700 dark:text-primary">{{ index }}</span>
      <span>{{ id.replaceAll('-', ' ') }}</span>
    </div>
    <div class="mt-6 grid items-center gap-4 lg:gap-16" :class="$slots.default && 'lg:grid-cols-2'">
      <h2 class="max-w-[26ch] font-heading text-[min(9vw,36px)]/[1.05] font-medium tracking-[-0.035em] text-balance text-highlighted sm:text-[48px]/[1.04] lg:text-[min(4.5vw,56px)]/[1.02]">
        {{ title }}
        <span v-if="sub" class="block text-muted">{{ sub }}</span>
      </h2>
      <p v-if="$slots.default" class="max-w-[54ch] text-base/7 text-pretty text-toned sm:text-[17px]">
        <slot />
      </p>
    </div>
  </header>
</template>
