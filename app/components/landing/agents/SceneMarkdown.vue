<script setup lang="ts">
// Response sizes for the data fetching guide, November 2026.
const html = { label: 'HTML', icon: 'i-lucide-code-xml', detail: 'Accept: text/html', size: 824 }
const markdown = { label: 'Markdown', icon: 'i-simple-icons-markdown', detail: 'Accept: text/markdown', size: 34 }
const formats = [html, markdown]
const active = ref(1)
const format = computed(() => formats[active.value]!)

const htmlLines = [
  '<!DOCTYPE html><html lang="en" data-capo="">',
  '<head><meta charset="utf-8"><meta name="viewport" content="width=device-width">',
  '<link rel="modulepreload" crossorigin href="/_nuxt/Bx8f2Kq1.js">',
  '<link rel="stylesheet" href="/_nuxt/entry.CqP3x1Lw.css" crossorigin>',
  '<script type="module" src="/_nuxt/D4kL0aQz.js" crossorigin></scr' + 'ipt>',
  '<body><div id="__nuxt"><div class="min-h-screen flex flex-col">',
  '<header class="sticky top-0 z-50 border-b backdrop-blur">…</header>',
  '<h1 class="text-4xl font-bold tracking-tight">Data fetching</h1>'
]

const markdownLines: [string, string][] = [
  ['# ', 'Data fetching'],
  ['', ''],
  ['', 'Nuxt comes with two composables and a'],
  ['', 'built-in library to fetch data:'],
  ['', '`useFetch`, `useAsyncData` and `$fetch`.'],
  ['```', 'ts'],
  ['', 'await useFetch(\'/api/products\')'],
  ['```', '']
]
</script>

<template>
  <div class="overflow-hidden rounded-xl border border-(--hair)">
    <LandingAgentsSceneTabs v-slot="{ index }" v-model="active" :items="formats" role="group" aria-label="Response format">
      <div class="h-40 overflow-x-auto px-3 py-3 font-mono text-[clamp(11px,3.1vw,11.5px)]/[17px] max-[340px]:px-2 sm:overflow-hidden sm:mask-b-from-70% sm:px-4">
        <pre v-if="formats[index] === html" class="text-muted sm:mask-r-from-75%"><span v-for="(l, i) in htmlLines" :key="i" class="block whitespace-pre">{{ l }}</span></pre>
        <pre v-else><span v-for="(l, i) in markdownLines" :key="i" class="block min-h-[17px] whitespace-pre"><span class="text-primary">{{ l[0] }}</span><span :class="l[0] === '# ' ? 'text-highlighted' : 'text-muted'">{{ l[1] }}</span></span></pre>
      </div>
    </LandingAgentsSceneTabs>

    <div class="flex h-11 items-center gap-4 border-t border-(--hair) px-3.5 font-mono text-[11px]/none" aria-live="polite">
      <span class="text-dimmed">Response</span>
      <span class="relative h-1 flex-1 overflow-hidden rounded-full bg-elevated">
        <span class="bar absolute inset-y-0 left-0 rounded-full motion-safe:transition-[width,background-color] motion-safe:duration-500" :class="format === markdown ? 'bg-primary' : 'bg-(--ui-border-accented)'" :style="{ width: `${format.size / html.size * 100}%` }" />
      </span>
      <span class="w-[52px] text-end tabular-nums" :class="format === markdown ? 'text-green-700 dark:text-primary' : 'text-highlighted'">{{ format.size }} KB</span>
    </div>
  </div>
</template>

<style scoped>
.bar { transition-timing-function: cubic-bezier(0.65, 0, 0.25, 1); }
</style>
