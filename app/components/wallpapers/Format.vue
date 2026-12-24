<script setup lang="ts">
const format = defineModel<WallpaperFormat>({ required: true })

const items = wallpaperFormats.map(item => ({
  ...item,
  onSelect: () => format.value = item
}))
</script>

<template>
  <UDropdownMenu :items="items" :content="{ align: 'start' }" :ui="{ content: 'min-w-64 rounded-xl', item: 'p-2 gap-2' }">
    <button class="group inline-flex items-center gap-2 py-3 -my-3 text-sm text-white/80 hover:text-white transition-colors rounded-md focus-visible:outline-primary" aria-label="Choose screen size">
      <UIcon :name="format.icon" class="size-4" />
      {{ format.label }}
      <span class="text-white/60 tabular-nums">{{ format.width }} × {{ format.height }}</span>
      <UIcon name="i-lucide-chevron-down" class="size-3.5 transition-transform group-data-[state=open]:rotate-180" />
    </button>
    <template #item-trailing="{ item }">
      <span class="ml-auto text-xs tabular-nums text-muted">{{ item.width }} × {{ item.height }}</span>
      <UIcon name="i-lucide-check" class="size-4 text-primary" :class="{ invisible: item.label !== format.label }" />
    </template>
  </UDropdownMenu>
</template>
