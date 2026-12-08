<script setup lang="ts">
const promptA = 'add a products page and an API route'
const promptB = 'find a linen shirt under €60 and add it to the cart'

const islands = [
  {
    class: 'i1',
    a: ['~shop/~', '├─ app/pages/index.vue', '├─ ^app/pages/products.vue^', '├─ app/components/ProductCard.vue', '├─ ^server/api/products.get.ts^', '└─ nuxt.config.ts'],
    b: ['~webmcp · window tools~', '├─ search_products({ query })   ~readOnly~', '│  └─ ^"linen", 60^ → 1 result', '├─ ^addToCart(sku)^               ~@tool~', '│  └─ ^"linen-shirt"^ → cart 1', '└─ called where a user clicks']
  },
  {
    class: 'i2',
    a: ['~routes~', '├─ /                     ~page~', '├─ ^/products^             ~page~', '└─ ^GET /api/products^     ~handler~', '~auto-imports~', '└─ <ProductCard />   useFetch()'],
    b: ['~server/mcp/~', '├─ tools/search-products.ts', '├─ tools/get-order.ts', '├─ resources/catalog.ts', '└─ served at ^/mcp^']
  },
  {
    class: 'i3',
    a: ['~dev server~', '├─ typecheck   ^✓^', '├─ problems    0', '└─ ready       localhost:3000'],
    b: ['~GET /products  accept: text/markdown~', '├─ ^200^  # Products', '│  └─ Linen shirt · €54', '├─ /sitemap.md', '└─ /llms.txt   /robots.txt']
  }
]

const latticeA = ['app/', 'pages/', 'components/', 'composables/', 'layouts/', 'middleware/', 'plugins/', 'utils/', 'server/', 'api/', 'routes/', 'public/', 'content/', 'nuxt.config.ts', 'app.vue', 'error.vue', 'index.vue', '[id].vue', 'useFetch()', 'useState()', 'definePageMeta()', '<NuxtPage />', '<NuxtLink />', 'defineEventHandler()', 'posts.get.ts', 'login.post.ts', 'app.config.ts', 'runtimeConfig']
const latticeB = ['/mcp', 'tools/call', 'tools/list', '@tool', 'text/markdown', 'resources/read', 'readOnlyHint', 'defineMcpTool()', 'defineAgentTool()', 'useAgentTool()', 'inputSchema', 'webmcp: true', 'description', 'z.object()', 'execute()', 'annotations', 'prompts/list', '.md', 'X-MCP-Tools', 'navigator.modelContext', 'signal', 'handler()', 'mcp-toolkit']

const live = ref(false)
const typed = ref(promptA)
</script>

<template>
  <section class="hero relative isolate overflow-hidden bg-default">
    <div aria-hidden="true" class="dots absolute inset-0 transition-opacity duration-300" :class="live && 'opacity-0'" />
    <AgentsLabH4Island
      v-for="(island, i) in islands"
      :key="i"
      :a="island.a"
      :b="island.b"
      :class="[island.class, 'transition-opacity duration-300', live && 'opacity-0']"
    />
    <AgentsLabH4Field
      :prompt-a="promptA"
      :prompt-b="promptB"
      :lattice-a="latticeA"
      :lattice-b="latticeB"
      class="absolute inset-0 size-full transition-opacity duration-300"
      :class="live ? 'opacity-100' : 'opacity-0'"
      @ready="live = true"
      @typed="typed = $event"
    />

    <UContainer class="pointer-events-none relative flex h-full flex-col">
      <div data-calm class="copy pointer-events-auto">
        <NuxtLink
          to="#webmcp"
          class="group inline-flex h-8 items-center gap-2.5 rounded-full border border-default bg-default/80 ps-[3px] pe-3 text-[13px] text-muted backdrop-blur transition-colors hover:border-accented hover:text-highlighted"
        >
          <span class="inline-flex h-6 items-center rounded-full bg-primary/10 px-2.5 font-mono text-[11px]/none text-primary">4.7</span>
          WebMCP built in
          <UIcon name="i-lucide-arrow-right" class="size-3.5 transition-transform group-hover:translate-x-0.5" />
        </NuxtLink>

        <h1 class="title font-heading font-semibold text-highlighted">
          Made for humans.<br>
          <span class="text-primary">Perfect for agents.</span>
        </h1>

        <p class="lede text-pretty text-muted">
          We built Nuxt's conventions so humans always know where things go. That turns out to be what an agent needs too: to build your app, and to use the one you ship.
        </p>

        <div class="ctas flex flex-wrap gap-3">
          <UButton
            to="#connect-your-agent"
            label="Connect your agent"
            trailing-icon="i-lucide-arrow-down"
            size="lg"
            class="cta"
          />
          <UButton
            to="/evals"
            label="See the evals"
            trailing-icon="i-lucide-arrow-right"
            color="neutral"
            variant="subtle"
            size="lg"
            class="cta"
          />
        </div>
      </div>

      <div data-rail class="bar pointer-events-auto mt-auto flex flex-col gap-4 border-t border-default pt-5">
        <p class="prompt font-mono text-highlighted">
          <span data-prompt-origin class="text-primary">›</span>
          {{ typed }}<span aria-hidden="true" class="caret" />
        </p>
      </div>
    </UContainer>
  </section>
</template>

<style scoped>
.hero {
  /* the glyph cell (11px/16px mono), so the poster islands sit on the grid the canvas draws */
  --cw: 6.6226px;
  --ch: 16px;
  height: 900px;
}
.copy { max-width: 760px; padding-top: 40px; }
.title { margin-top: 24px; font-size: 42px; line-height: 1.02; letter-spacing: -0.035em; }
.lede { margin-top: 20px; max-width: 480px; color: var(--ui-text-toned); font-size: 16px; line-height: 1.6; }
.ctas { margin-top: 28px; }
.bar { padding-bottom: 32px; }
.prompt { height: 40px; font-size: 13px; line-height: 20px; }
.i1 { left: 16px; top: round(51%, var(--ch)); }
.i2 { display: none; }
.i3 { left: 16px; top: round(69%, var(--ch)); }

@media (min-width: 640px) {
  .hero { --cw: 7.2246px; --ch: 18px; height: 900px; }
  .copy { padding-top: 64px; }
  .title { font-size: 56px; line-height: 1; }
  .lede { font-size: 18px; }
  .i1, .i3 { left: round(24px, var(--cw)); }
}

@media (min-width: 1024px) {
  .i1, .i3 { left: round(32px, var(--cw)); }
}

@media (min-width: 1280px) {
  .hero { height: clamp(720px, calc(100svh - 64px), 920px); }
  .copy { padding-top: 96px; }
  .title { margin-top: 32px; font-size: 80px; line-height: 0.98; letter-spacing: -0.045em; }
  .lede { margin-top: 28px; max-width: 500px; }
  .ctas { margin-top: 32px; }
  .cta { height: 44px; padding-inline: 16px; font-size: 15px; }
  .bar { flex-direction: row; align-items: flex-end; justify-content: space-between; padding-bottom: 48px; }
  .prompt { height: 20px; }
  .i1 { left: round(56%, var(--cw)); top: round(17%, var(--ch)); }
  .i2 { display: block; left: round(75%, var(--cw)); top: round(39%, var(--ch)); }
  .i3 { left: round(56%, var(--cw)); top: round(61%, var(--ch)); }
}

.dots {
  background-image: radial-gradient(circle at calc(var(--cw) / 2) calc(var(--ch) / 2), var(--f-dot) 0.85px, transparent 1.35px);
  background-size: calc(var(--cw) * 2) var(--ch);
  mask-image: linear-gradient(to bottom, transparent, #000 14%, #000 80%, transparent);
}

.caret {
  display: inline-block;
  width: 1px;
  height: 14px;
  margin-inline-start: 2px;
  vertical-align: -2px;
  background: var(--ui-text-highlighted);
  animation: blink 1.1s steps(1) infinite;
}

@keyframes blink {
  50% { opacity: 0; }
}

@media (prefers-reduced-motion: reduce) {
  .caret {
    animation: none;
  }
}
</style>
