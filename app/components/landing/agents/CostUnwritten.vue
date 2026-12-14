<script setup lang="ts">
const root = ref<HTMLElement>()
const visible = useElementVisibility(root, { threshold: 0.4 })
const resolved = [
  ['Page route', '/products'],
  ['Auto-import', 'ProductCard.vue'],
  ['Type inferred from', 'products.get.ts'],
  ['Hydration', 'Reuses server data']
]
</script>

<template>
  <div class="grid min-w-0 gap-8 font-mono text-[11px]/5 text-muted sm:text-[12px] lg:grid-cols-2 lg:gap-16">
    <figure>
      <figcaption class="mb-4 flex items-center gap-2 text-highlighted">
        <UIcon name="i-lucide-file-code" class="size-4 text-dimmed" />
        app/pages/products.vue
      </figcaption>
      <code class="block leading-7">
        <span class="block">const { <span class="text-highlighted">data</span> } = await <span class="text-green-700 dark:text-primary">useFetch</span>('/api/products')</span>
        <span class="block">&lt;<span class="text-green-700 dark:text-primary">ProductCard</span> v-for="p in data"</span>
        <span class="block ps-4">:key="p.id" :product="p"</span>
        /&gt;
      </code>
    </figure>
    <figure ref="root" :class="{ resolving: visible }">
      <figcaption class="mb-4 flex items-center gap-2 text-highlighted">
        <UIcon name="i-custom-nuxt" class="size-4 text-primary" />
        Resolved by Nuxt
      </figcaption>
      <dl class="grid gap-2">
        <div v-for="([label, value], i) in resolved" :key="label" class="flex items-baseline gap-2 sm:gap-3" :style="{ '--delay': `${i * 180}ms` }">
          <dt class="flex flex-1 items-baseline gap-2 after:flex-1 after:border-b after:border-dotted after:border-accented sm:gap-3">
            {{ label }}
          </dt>
          <dd class="flex items-center gap-2 text-highlighted">
            {{ value }}
            <UIcon name="i-lucide-check" class="size-3.5 text-primary" />
          </dd>
        </div>
      </dl>
    </figure>
  </div>
</template>

<style scoped>
@media (prefers-reduced-motion: no-preference) {
  .resolving dt::after {
    transform-origin: left;
    animation: trace 360ms ease-out var(--delay) backwards;
  }
  .resolving dd {
    animation: resolve 450ms ease-out calc(var(--delay) + 200ms) backwards;
  }
  @keyframes trace {
    from { transform: scaleX(0); }
  }
  @keyframes resolve {
    from { opacity: 0.55; transform: translateX(-4px); }
    50% { color: var(--seam-accent); }
  }
}
</style>
