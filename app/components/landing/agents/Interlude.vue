<script setup lang="ts">
// A second, smaller instance of the hero field: the same project, read from the other side.
const islands = [
  {
    class: 'j1',
    a: ['~you write~', '├─ app/pages/products.vue', '├─ server/api/products.get.ts', '└─ server/mcp/tools/search-products.ts'],
    b: ['~their agent reads~', '├─ ^GET /products.md^', '├─ ^tools/call^ search-products', '└─ ^addToCart("M")^   ~@tool~']
  }
]
const lattice = ['pages/', 'server/', 'api/', 'mcp/', 'useFetch()', 'nuxt.config.ts', 'components/', 'routes/']
const latticeB = ['/mcp', 'text/markdown', '@tool', 'tools/list', 'readOnlyHint', '/llms.txt', 'inputSchema', '.md']

const live = ref(false)
</script>

<template>
  <section aria-labelledby="interlude-title" class="interlude relative isolate overflow-hidden bg-default">
    <div aria-hidden="true" class="dots absolute inset-0" :class="live && 'opacity-0'" />
    <LandingAgentsIsland
      v-for="(island, i) in islands"
      :key="i"
      :a="island.a"
      :b="island.b"
      :class="[island.class, live && 'opacity-0']"
    />
    <LandingAgentsField
      :lattice-a="lattice"
      :lattice-b="latticeB"
      class="absolute inset-0 size-full"
      :class="live ? 'opacity-100' : 'opacity-0'"
      @ready="live = true"
    />
    <UContainer class="pointer-events-none relative flex items-start pt-10 pb-52 sm:h-full sm:pt-14 sm:pb-0 lg:items-center lg:pt-0">
      <div data-calm class="max-w-[420px]">
        <h2 id="interlude-title" class="font-heading text-[32px]/[1.1] font-medium tracking-[-0.02em] text-balance text-highlighted sm:text-[40px]/[1.1]">
          What happens when an agent visits your app?
        </h2>
        <p class="mt-4 text-[15px]/6 text-pretty text-muted sm:text-[16px]/[1.6]">
          Your coding agent had the whole repo. A visitor’s agent starts with a URL. You can give it a page to read and a set of actions it can take.
        </p>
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

.j1 {
  left: 16px;
  bottom: 72px;
}

@media (min-width: 640px) {
  .interlude { height: 560px; }
  .j1 { top: 66%; bottom: auto; }
}

@media (min-width: 1024px) {
  .interlude {
    height: 480px;
  }

  .j1 {
    left: 58%;
    top: 34%;
  }
}
</style>
