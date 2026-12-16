<script setup lang="ts">
import type { OssPartner } from '#shared/types'

const props = withDefaults(defineProps<{
  partners: OssPartner[]
  /** Most partners per row; a short last row stretches instead of leaving empty cells. */
  columns?: number
  showDescription?: boolean
}>(), {
  columns: 3,
  showDescription: false
})

const rows = computed(() => {
  if (!props.partners.length) return []
  const count = Math.ceil(props.partners.length / props.columns)
  const perRow = Math.ceil(props.partners.length / count)
  return Array.from({ length: count }, (_, row) => props.partners.slice(row * perRow, (row + 1) * perRow))
})
</script>

<template>
  <div class="divide-y divide-default">
    <div v-for="(row, rowIndex) in rows" :key="rowIndex" class="flex flex-col sm:flex-row divide-y sm:divide-y-0 sm:divide-x divide-default">
      <NuxtLink
        v-for="partner in row"
        :key="partner.url"
        :to="partner.url"
        target="_blank"
        rel="noopener noreferrer"
        class="sm:flex-1 sm:basis-0 min-w-0 flex flex-col items-center justify-center hover:bg-muted/50 focus-visible:bg-muted/50 transition-colors outline-primary/25 focus-visible:outline-3 focus-visible:-outline-offset-3"
        :class="showDescription ? 'gap-3 px-6 py-8 text-center' : 'px-6 h-[84px] sm:h-[92px]'"
      >
        <div class="flex items-center justify-center shrink-0" :class="showDescription ? 'h-8' : 'h-7'">
          <template v-if="typeof partner.logo === 'string'">
            <img
              :src="partner.logo"
              :alt="partner.name"
              class="object-contain w-auto"
              :class="showDescription ? 'h-7 sm:h-8 max-w-[200px]' : 'h-6 sm:h-7 max-w-[180px]'"
            >
          </template>
          <template v-else>
            <img
              :src="partner.logo.light"
              :alt="partner.name"
              class="dark:hidden object-contain w-auto"
              :class="showDescription ? 'h-7 sm:h-8 max-w-[200px]' : 'h-6 sm:h-7 max-w-[180px]'"
            >
            <img
              :src="partner.logo.dark"
              :alt="partner.name"
              class="hidden dark:block object-contain w-auto"
              :class="showDescription ? 'h-7 sm:h-8 max-w-[200px]' : 'h-6 sm:h-7 max-w-[180px]'"
            >
          </template>
        </div>
        <p v-if="showDescription && partner.description" class="text-sm text-muted text-balance max-w-sm">
          {{ partner.description }}
        </p>
      </NuxtLink>
    </div>
  </div>
</template>
