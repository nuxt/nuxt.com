<script setup lang="ts">
const promptA = 'add a products page and an API route'
const promptB = 'add a medium linen shirt under €60 to my cart'

const islands = [
  {
    class: 'i1',
    a: ['~shop/~', '├─ app/pages/index.vue', '├─ ^app/pages/products.vue^', '├─ app/components/ProductCard.vue', '├─ ^server/api/products.get.ts^', '└─ nuxt.config.ts'],
    b: ['~webmcp · window tools~', '├─ ^selectSize("M")^         ~@tool~', '│  └─ size M · in stock', '├─ ^addToCart("M")^          ~@tool~', '│  └─ Linen shirt · €49', '└─ cart · 1 item']
  },
  {
    class: 'i2',
    a: ['~routes~', '├─ /                     ~page~', '├─ ^/products^             ~page~', '└─ ^GET /api/products^     ~handler~', '~auto-imports~', '└─ <ProductCard />   useFetch()'],
    b: ['~server/mcp/~', '├─ tools/search-products.ts', '├─ tools/get-order.ts', '├─ resources/catalog.ts', '└─ served at ^/mcp^']
  },
  {
    class: 'i3',
    a: ['~dev server~', '├─ typecheck   ^✓^', '├─ problems    0', '└─ ready       localhost:3000'],
    b: ['~GET /products  accept: text/markdown~', '├─ ^200^  # Products', '│  └─ Linen shirt · €49', '├─ /sitemap.md', '└─ /llms.txt   /robots.txt']
  }
]

const latticeA = ['app/', 'pages/', 'components/', 'composables/', 'layouts/', 'middleware/', 'plugins/', 'utils/', 'server/', 'api/', 'routes/', 'public/', 'content/', 'nuxt.config.ts', 'app.vue', 'error.vue', 'index.vue', '[id].vue', 'useFetch()', 'useState()', 'definePageMeta()', '<NuxtPage />', '<NuxtLink />', 'defineEventHandler()', 'posts.get.ts', 'login.post.ts', 'app.config.ts', 'runtimeConfig']
const latticeB = ['/mcp', 'tools/call', 'tools/list', '@tool', 'text/markdown', 'resources/read', 'readOnlyHint', 'defineMcpTool()', 'defineAgentTool()', 'useAgentTool()', 'inputSchema', 'webmcp: true', 'description', 'z.object()', 'execute()', 'annotations', 'prompts/list', '.md', 'X-MCP-Tools', 'navigator.modelContext', 'signal', 'handler()', 'mcp-toolkit']

const live = ref(false)
const typed = ref(promptA)
const pass = ref(0)
const still = ref<number>()
const scenes = [
  { label: 'Build', icon: 'i-lucide-code-xml', prompt: promptA },
  { label: 'Shop', icon: 'i-lucide-shopping-bag', prompt: promptB }
]
const active = computed(() => still.value ?? pass.value)
</script>

<template>
  <section class="hero relative isolate overflow-hidden bg-default" :class="{ 'poster-b': !live && active === 1 }">
    <div aria-hidden="true" class="dots absolute inset-0 transition-opacity duration-300" :class="live && 'opacity-0'" />
    <AgentsIsland
      v-for="(island, i) in islands"
      :key="i"
      :a="island.a"
      :b="island.b"
      :class="[island.class, 'transition-opacity duration-300', live && 'opacity-0']"
    />
    <AgentsField
      :prompt-a="promptA"
      :prompt-b="promptB"
      :lattice-a="latticeA"
      :lattice-b="latticeB"
      :still="still"
      class="absolute inset-0 size-full transition-opacity duration-300"
      :class="live ? 'opacity-100' : 'opacity-0'"
      @ready="live = true"
      @typed="typed = $event"
      @pass="pass = $event"
    />

    <UContainer class="pointer-events-none relative flex h-full flex-col">
      <div data-calm class="copy pointer-events-auto">
        <div class="flex h-8 items-center gap-3 text-[13px]">
          <h1 class="flex items-center gap-2 font-medium text-highlighted">
            <UIcon name="i-custom-agents" class="size-4.5 text-primary" />
            Nuxt for agents
          </h1>
          <NuxtLink to="#webmcp" class="group inline-flex items-center gap-1.5 border-s border-accented ps-3 text-muted transition-colors hover:text-highlighted">
            Try WebMCP
            <UIcon name="i-lucide-arrow-right" class="size-3.5 motion-safe:transition-transform group-hover:translate-x-0.5" />
          </NuxtLink>
        </div>

        <p class="title font-heading font-semibold text-highlighted">
          Made for humans.<br>
          <span class="text-primary">Perfect for agents.</span>
        </p>

        <p class="lede text-pretty text-muted">
          Nuxt’s conventions tell coding agents where to work. Types catch mistakes. Once you ship, agents can read your pages and call the tools you share.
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
            to="#first-try"
            label="See results"
            trailing-icon="i-lucide-arrow-down"
            :ui="{ trailingIcon: 'max-[375px]:hidden' }"
            color="neutral"
            variant="subtle"
            size="lg"
            class="cta"
          />
        </div>
      </div>

      <div data-rail class="bar pointer-events-auto mt-auto flex flex-col gap-2 border-t border-default pt-3 md:flex-row md:items-center md:justify-between">
        <p class="prompt font-mono text-highlighted" aria-hidden="true">
          <span data-prompt-origin class="me-[1ch] text-primary">›</span>
          <span v-if="live">{{ typed }}<span v-if="still == null || typed !== scenes[active]!.prompt" class="caret" /></span>
          <span v-else :key="active" class="motion-safe:animate-[fade-in_300ms_ease-out]">{{ scenes[active]!.prompt }}</span>
        </p>
        <div class="flex items-center gap-1 font-mono text-[12px]" role="group" aria-label="Agent examples">
          <button
            v-for="(scene, i) in scenes"
            :key="scene.label"
            type="button"
            :aria-pressed="active === i"
            :aria-label="`${scene.label}: ${scene.prompt}`"
            class="flex h-9 items-center gap-2 rounded-md px-3 transition-colors hover:bg-muted focus-visible:outline-primary"
            :class="active === i ? 'text-highlighted' : 'text-muted hover:text-highlighted'"
            @click="still = i"
          >
            <UIcon :name="scene.icon" class="size-4 transition-colors" :class="active === i && 'text-primary'" />
            {{ scene.label }}
          </button>
          <button
            type="button"
            :class="!live && 'invisible'"
            :aria-label="still == null ? 'Pause examples' : 'Play examples'"
            class="ms-1 grid size-9 place-items-center rounded-full border border-default text-muted transition-colors hover:border-accented hover:text-highlighted focus-visible:outline-primary motion-reduce:hidden"
            @click="still = still == null ? pass : undefined"
          >
            <UIcon :name="still == null ? 'i-lucide-pause' : 'i-lucide-play'" class="size-3.5" />
          </button>
        </div>
      </div>
    </UContainer>
  </section>
</template>

<style scoped>
.hero {
  /* the glyph cell (11px/16px mono), so the poster islands sit on the grid the canvas draws */
  --cw: 6.6226px;
  --ch: 16px;
  height: clamp(780px, calc(100svh - 64px), 860px);
}
.copy { max-width: 760px; padding-top: 40px; }
.title { margin-top: 24px; font-size: min(11vw, 42px); line-height: 1.02; letter-spacing: -0.035em; }
.lede { margin-top: 20px; max-width: 480px; color: var(--ui-text-toned); font-size: 16px; line-height: 1.6; }
.ctas { margin-top: 28px; }
.bar { padding-bottom: 24px; }
.prompt { height: 40px; font-size: 13px; line-height: 20px; }
.i1 { left: 16px; top: round(52%, var(--ch)); }
.i2 { display: none; }
.i3 { left: 16px; top: round(67%, var(--ch)); }

@media (max-width: 374px) {
  .hero { height: 870px; }
  .i1 { top: round(54%, var(--ch)); }
  .i3 { top: round(69%, var(--ch)); }
}

@media (min-width: 640px) {
  .hero { --cw: 7.2246px; --ch: 18px; height: 900px; }
  .copy { padding-top: 64px; }
  .title { font-size: 56px; line-height: 1; }
  .lede { font-size: 18px; }
  .i1, .i3 { left: round(24px, var(--cw)); }
}

@media (min-width: 1024px) {
  .hero { height: clamp(720px, calc(100svh - 64px), 920px); }
  .copy { padding-top: min(7.5vw, 96px); }
  .title { margin-top: 32px; font-size: min(6.25vw, 80px); line-height: 0.98; letter-spacing: -0.045em; }
  .lede { margin-top: 28px; max-width: 500px; }
  .ctas { margin-top: 32px; }
  .cta { height: 44px; padding-inline: 16px; font-size: 15px; }
  .bar { padding-bottom: 40px; }
  .prompt { height: 20px; }
  .i1 { left: round(56%, var(--cw)); top: round(17%, var(--ch)); }
  .i2 { display: block; left: round(min(75%, 100% - 288px), var(--cw)); top: round(39%, var(--ch)); }
  .i3 { left: round(56%, var(--cw)); top: round(61%, var(--ch)); }
}

.dots {
  background: var(--f-dot);
  mask: radial-gradient(circle at calc(var(--cw) / 2) calc(var(--ch) / 2), #000 0.85px, transparent 1.35px) 0 0 / calc(var(--cw) * 2) var(--ch),
    linear-gradient(to bottom, transparent, #000 14%, #000 80%, transparent);
  mask-composite: intersect;
}

@media (prefers-reduced-motion: no-preference) {
  .dots::after {
    content: '';
    position: absolute;
    inset: 0;
    background: linear-gradient(115deg, transparent 35%, var(--f-pri), transparent 65%);
    opacity: 0.5;
    animation: sweep 2.4s ease-out forwards;
  }
  @keyframes sweep {
    from { transform: translateX(-80%); }
    to { transform: translateX(100%); }
  }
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
