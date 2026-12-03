<script lang="ts" setup>
const props = defineProps<{
  headline?: string
  title: string
  description?: string
  version?: string
}>()

// Each section always gets the same range, so its pages match and the others differ.
const SECTIONS = ['Get Started', 'Directory Structure', 'Guide', 'API', 'Deploy To', 'Community']
const index = SECTIONS.indexOf(props.headline ?? '')
const frame = index >= 0 ? index : [...(props.headline ?? '')].reduce((sum, char) => sum + char.charCodeAt(0), 0) % SECTIONS.length
</script>

<template>
  <OgCard :background="`/og/peak-${frame}.webp`" :title="title" :headline="headline" :version="version" :description="description" />
</template>
