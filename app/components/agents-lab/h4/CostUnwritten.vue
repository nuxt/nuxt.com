<script setup lang="ts">
// The two lines an agent writes for a products page, next to what Nuxt's conventions carry
// for it: code it doesn't write or read back, and fixes it doesn't have to guess.
const written = [
  `const { data } = await useFetch('/api/products')`,
  `<ProductCard v-for="p in data" :product="p" />`
]

const handled = [
  { what: 'imports', how: 'auto-imported' },
  { what: 'fetching, payload, hydration', how: 'useFetch()' },
  { what: 'response types', how: 'inferred from the handler' },
  { what: 'adding a module', how: 'nuxt module add' },
  { what: 'what to fix', how: 'named in the error' }
]

const root = ref<HTMLElement>()
const visible = useElementVisibility(root, { threshold: 0.4 })
const seen = ref(false)
watch(visible, (v) => {
  if (v) seen.value = true
}, { immediate: true })
</script>

<template>
  <div ref="root" class="grid grid-cols-[minmax(0,1fr)] gap-10 pt-10 lg:grid-cols-[minmax(0,1fr)_minmax(0,1fr)] lg:gap-16" :class="{ seen }">
    <div>
      <p class="font-mono text-[11px]/none text-dimmed">
        app/pages/products.vue
      </p>
      <ol class="mt-5 flex flex-col gap-2 font-mono text-[11px]/[1.6] sm:text-[12.5px]/[1.6]">
        <li v-for="(line, i) in written" :key="i" class="flex gap-3 sm:gap-4">
          <span class="w-2 shrink-0 text-right text-dimmed tabular-nums">{{ i + 1 }}</span>
          <code class="min-w-0 overflow-x-auto whitespace-pre text-highlighted">{{ line }}</code>
        </li>
      </ol>
      <p class="mt-5 font-mono text-[11px]/none text-dimmed">
        2 lines written by the agent
      </p>
    </div>

    <div>
      <p class="font-mono text-[11px]/none text-dimmed">
        handled by Nuxt
      </p>
      <ul class="mt-5 flex flex-col gap-2 font-mono text-[12px]/[1.6] sm:text-[12.5px]/[1.6]">
        <li v-for="(h, i) in handled" :key="h.what" class="row flex items-baseline gap-3" :style="{ '--d': `${i * 90}ms` }">
          <span class="shrink-0 text-default">{{ h.what }}</span>
          <span aria-hidden="true" class="min-w-4 flex-1 translate-y-[-3px] border-b border-dotted border-(--ui-border-accented)" />
          <span class="shrink-0 text-primary">{{ h.how }}</span>
        </li>
      </ul>
    </div>
  </div>
</template>

<style scoped>
.row {
  opacity: 0;
  transform: translateY(4px);
  transition: opacity 0.4s ease var(--d), transform 0.4s ease var(--d);
}
.seen .row { opacity: 1; transform: none; }
@media (prefers-reduced-motion: reduce) {
  .row { opacity: 1; transform: none; transition: none; }
}
</style>
