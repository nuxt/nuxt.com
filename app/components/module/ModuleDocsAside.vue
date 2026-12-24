<script setup lang="ts">
import type { NavigationItem } from '@nuxt/content'

defineProps<{
  navigation: NavigationItem[]
}>()
</script>

<template>
  <UPageAside>
    <UContentNavigation
      :navigation="navigation"
      :collapsible="false"
      highlight
    />
  </UPageAside>
</template>
