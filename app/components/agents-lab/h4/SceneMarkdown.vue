<script setup lang="ts">
// One request, two Accept headers. The response switches between the HTML an agent
// would otherwise have to dig through and the Markdown it gets instead, and the bar
// shows the real response sizes for this page (measured November 2026).
const root = ref<HTMLElement>()
const visible = useElementVisibility(root, { threshold: 0.4 })
const md = ref(false)
let timer: ReturnType<typeof setInterval> | undefined

watch(visible, (v) => {
  clearInterval(timer)
  if (!v || window.matchMedia('(prefers-reduced-motion: reduce)').matches) return
  timer = setInterval(() => (md.value = !md.value), 3200)
})
onBeforeUnmount(() => clearInterval(timer))

const html = [
  '<!DOCTYPE html><html lang="en" data-capo="">',
  '<head><meta charset="utf-8"><meta name="viewport" content="width=device-width">',
  '<link rel="modulepreload" crossorigin href="/_nuxt/Bx8f2Kq1.js">',
  '<link rel="stylesheet" href="/_nuxt/entry.CqP3x1Lw.css" crossorigin>',
  '<script type="module" src="/_nuxt/D4kL0aQz.js" crossorigin></scr' + 'ipt>',
  '<body><div id="__nuxt"><div class="min-h-screen flex flex-col">',
  '<header class="sticky top-0 z-50 border-b backdrop-blur">…</header>',
  '<h1 class="text-4xl font-bold tracking-tight">Data fetching</h1>'
]

const markdown: [string, string][] = [
  ['# ', 'Data fetching'],
  ['', ''],
  ['', 'Nuxt comes with two composables and a built-in'],
  ['', 'library to fetch data: `useFetch`, `useAsyncData`'],
  ['', 'and `$fetch`.'],
  ['', ''],
  ['```', 'ts'],
  ['', 'const { data } = await useFetch(\'/api/modules\')']
]
</script>

<template>
  <div ref="root" class="absolute inset-0 pt-10" aria-hidden="true">
    <div class="doc overflow-hidden rounded-xl border border-(--hair)">
      <div class="flex h-10 items-center gap-3 border-b border-(--hair) px-3.5 font-mono text-[11px]/none">
        <span class="min-w-0 truncate text-dimmed">GET /docs/getting-started/data-fetching</span>
        <span class="ms-auto flex shrink-0 items-center gap-2">
          <span class="text-dimmed max-sm:hidden">Accept</span>
          <span class="accept relative inline-grid h-6 overflow-hidden rounded-[6px] px-2 transition-colors duration-500" :class="md ? 'bg-primary/10 text-primary' : 'bg-elevated text-muted'">
            <span class="col-start-1 row-start-1 self-center transition-[opacity,translate] duration-500" :class="md ? '-translate-y-2 opacity-0' : 'opacity-100'">text/html</span>
            <span class="col-start-1 row-start-1 self-center transition-[opacity,translate] duration-500" :class="md ? 'opacity-100' : 'translate-y-2 opacity-0'">text/markdown</span>
          </span>
        </span>
      </div>

      <div class="relative h-[150px] overflow-hidden px-4 py-3.5 font-mono text-[11.5px]/[17px] sm:px-5">
        <pre class="absolute inset-x-4 top-3.5 m-0 overflow-hidden text-dimmed mask-r-from-75% transition-opacity duration-500 sm:inset-x-5" :class="md ? 'opacity-0' : 'opacity-100'"><span v-for="(l, i) in html" :key="i" class="block whitespace-pre">{{ l }}</span></pre>
        <pre class="absolute inset-x-4 top-3.5 m-0 transition-opacity duration-500 sm:inset-x-5" :class="md ? 'opacity-100' : 'opacity-0'"><span v-for="(l, i) in markdown" :key="i" class="block min-h-[17px] whitespace-pre"><span class="text-primary">{{ l[0] }}</span><span :class="l[0] === '# ' ? 'text-highlighted' : 'text-muted'">{{ l[1] }}</span></span></pre>
      </div>

      <div class="flex h-12 items-center gap-4 border-t border-(--hair) px-3.5 font-mono text-[11px]/none">
        <span class="text-dimmed">Response</span>
        <span class="relative h-1 flex-1 overflow-hidden rounded-full bg-elevated">
          <span class="bar absolute inset-y-0 left-0 rounded-full transition-[width,background-color] duration-700" :class="md ? 'w-[4.13%] bg-primary' : 'w-full bg-(--ui-border-accented)'" />
        </span>
        <span class="w-[52px] text-end tabular-nums transition-colors duration-500" :class="md ? 'text-primary' : 'text-highlighted'">{{ md ? '34 KB' : '824 KB' }}</span>
      </div>
    </div>
  </div>
</template>

<style scoped>
.doc {
  background: var(--ui-bg);
  box-shadow: 0 1px 2px rgb(0 0 0 / 0.05), 0 24px 48px -28px rgb(0 0 0 / 0.35);
}

:global(.dark) .doc {
  background: var(--ui-bg-muted);
  box-shadow: inset 0 1px 0 rgb(255 255 255 / 0.04), 0 24px 48px -24px rgb(0 0 0 / 0.9);
}

.bar { transition-timing-function: cubic-bezier(0.65, 0, 0.25, 1); }
</style>
