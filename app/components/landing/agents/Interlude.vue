<script setup lang="ts">
const props = defineProps<{
  scene: 'build' | 'visit'
  title: string
  description: string
}>()

const lattice = ['app/', 'pages/', 'server/', 'api/', 'useFetch()', 'nuxt.config.ts', 'components/', 'routes/']
const scenes = {
  build: {
    a: [
      '~Your agent writes~',
      '├─ app/components/^ProductCard.vue^',
      '├─ app/composables/^useProducts.ts^',
      '└─ server/api/^products.get.ts^'
    ],
    b: [
      '~Nuxt provides~',
      '├─ ^<ProductCard />^    auto-import',
      '├─ ^useProducts()^      auto-import',
      '└─ ^GET /api/products^  inferred types'
    ],
    lattice: ['<NuxtPage />', 'useProducts()', 'useFetch()', 'defineProps()', 'useState()', '$fetch()', 'ProductCard', 'index.vue']
  },
  visit: {
    a: ['~you write~', '├─ app/pages/products.vue', '├─ server/api/products.get.ts', '└─ server/mcp/tools/search-products.ts'],
    b: ['~their agent reads~', '├─ ^GET /products.md^', '├─ ^tools/call^ search-products', '└─ ^addToCart("M")^   ~@tool~'],
    lattice: ['/mcp', 'text/markdown', '@tool', 'tools/list', 'readOnlyHint', '/llms.txt', 'inputSchema', '.md']
  }
}

const example = computed(() => scenes[props.scene])
const live = ref(false)
</script>

<template>
  <section aria-labelledby="interlude-title" class="interlude agents-field relative isolate overflow-hidden bg-default" :class="scene">
    <div aria-hidden="true" class="dots absolute inset-0" :class="live && 'opacity-0'" />
    <LandingAgentsIsland
      :a="example.a"
      :b="example.b"
      class="example"
      :class="live && 'opacity-0'"
    />
    <LandingAgentsField
      :lattice-a="lattice"
      :lattice-b="example.lattice"
      class="absolute inset-0 size-full"
      :class="live ? 'opacity-100' : 'opacity-0'"
      @ready="live = true"
    />
    <UContainer class="relative flex items-start pt-10 pb-52 sm:h-full sm:pt-14 sm:pb-0 lg:items-center lg:pt-0">
      <div data-calm class="max-w-[420px]">
        <h2 id="interlude-title" class="font-heading text-[32px]/[1.1] font-medium tracking-[-0.02em] text-balance text-highlighted sm:text-[40px]/[1.1]">
          {{ title }}
        </h2>
        <p class="mt-4 text-[15px]/6 text-pretty text-muted sm:text-[16px]/[1.6]">
          {{ description }}
        </p>
        <slot />
      </div>
    </UContainer>
  </section>
</template>

<style scoped>
.dots {
  background-image: radial-gradient(circle at calc(var(--cw, 7.23px) / 2) calc(var(--ch, 18px) / 2), var(--f-dot) 0.85px, transparent 1.35px);
  background-size: calc(var(--cw, 7.23px) * 2) var(--ch, 18px);
  mask-image: linear-gradient(to bottom, transparent, #000 14%, #000 80%, transparent);
}

.light .build { --f-pri: #007a48; }

.build :deep(pre) {
  font-size: clamp(12px, 3.5vw, 14px);
  line-height: 1.5;
}

.example {
  left: 16px;
  bottom: 72px;
}

@media (min-width: 640px) {
  .interlude { height: 560px; }
  .example { top: 66%; bottom: auto; }
}

@media (min-width: 1024px) {
  .interlude {
    height: 480px;
  }

  .example {
    left: 58%;
    top: 34%;
  }
}
</style>
