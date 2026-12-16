<script setup lang="ts">
function tree(source: string, choices: string[], pick: number) {
  const lines = choices.map((choice, i) => {
    const branch = i === choices.length - 1 ? '└─' : '├─'
    return branch + (i === pick ? `^ ${choice} ^` : `~ ${choice} ~`)
  })
  const match = source.endsWith('/') ? source + choices[pick] : `${source}: ${choices[pick]}`
  return { lines: [source, ...lines], match }
}

// Each marked phrase in the prompt corresponds to one search, in order.
function prompt(markup: string) {
  const parts = markup.split('^').map((text, i) => ({ text, step: i % 2 ? (i + 1) / 2 : undefined }))
  return { text: markup.replaceAll('^', ''), parts }
}

const shirt = agentShopProducts[0]!
const scenes = [
  {
    label: 'Build', icon: 'i-lucide-code-xml',
    prompt: prompt('Update ^/products^ so each ^product card^ shows its ^price^.'),
    context: [
      tree('app/pages/', ['cart.vue', 'index.vue', 'products.vue'], 2),
      tree('app/components/', ['ProductCard.vue', 'ProductGrid.vue', 'ProductImage.vue'], 0),
      tree('server/api/products.get.ts', ['product.name', 'product.price', 'product.stock'], 1)
    ]
  },
  {
    label: 'Shop', icon: 'i-lucide-shopping-bag',
    prompt: prompt('Add a ^linen shirt under €60^ in ^medium^ to my ^cart^.'),
    context: [
      tree('GET /products.md', agentShopProducts.map(p => `${p.name} · ${p.price}`), 0),
      tree(`${shirt.name} · sizes`, ['S · Small', 'M · Medium', 'L · Large'], 1),
      {
        lines: ['@tool · WebMCP', '~├─ selectSize("M")~', '└─^ addToCart("M") ^', `   → 1 item · ${shirt.price}`],
        match: `addToCart("M"): 1 item, ${shirt.price}`
      }
    ]
  }
] as const
const [build, shop] = scenes
const islands = build.context.map(({ lines }, i) => ({ a: lines, b: shop.context[i]!.lines }))

const latticeA = ['app/', 'pages/', 'components/', 'composables/', 'layouts/', 'middleware/', 'plugins/', 'utils/', 'server/', 'api/', 'routes/', 'public/', 'content/', 'nuxt.config.ts', 'app.vue', 'error.vue', 'index.vue', '[id].vue', 'useFetch()', 'useState()', 'definePageMeta()', '<NuxtPage />', '<NuxtLink />', 'defineEventHandler()', 'posts.get.ts', 'login.post.ts', 'app.config.ts', 'runtimeConfig']
const latticeB = ['/mcp', 'tools/call', 'tools/list', '@tool', 'text/markdown', 'resources/read', 'readOnlyHint', 'defineMcpTool()', 'defineAgentTool()', 'useAgentTool()', 'inputSchema', 'webmcp: true', 'description', 'z.object()', 'execute()', 'annotations', 'prompts/list', '.md', 'X-MCP-Tools', 'navigator.modelContext', 'signal', 'handler()', 'mcp-toolkit']

const live = ref(false)
const typed = ref(build.prompt.text)
const pass = ref(0)
const search = ref({ started: islands.length, found: islands.length })
const selection = ref<{ pass: number, replay: boolean }>()
const active = computed(() => selection.value?.pass ?? pass.value)
const scene = computed(() => scenes[active.value]!)
const matches = computed(() => scene.value.context.map(row => row.match))
</script>

<template>
  <section class="hero agents-field relative isolate overflow-hidden bg-default" :class="{ 'poster-b': !live && active === 1 }">
    <svg v-if="!live" aria-hidden="true" class="poster absolute inset-0 size-full font-mono text-xs">
      <pattern id="agent-glyphs" width="432" height="144" patternUnits="userSpaceOnUse" fill="var(--f-dot)">
        <text x="0" y="12">· : / . + · · : · . : · ./ : · } . : - · . · : ... = · . ·</text>
        <text x="0" y="30">. · : · . · · / · . * . : . · . - . : · :: * · · · . / . +</text>
        <text x="0" y="48">: + . : · - · . : / . . + · : * - : . · . : · . · · + . .</text>
        <text x="0" y="66">· . · · . : + . ..: · . : . · . / · . . · : · % . · + . :</text>
        <text x="0" y="84">· · / : : · · * . + / . · : + · . · : · · . · : · - . . ·</text>
        <text x="0" y="102">. · . · . + - : · / . · · - : = : · % . · / · . : · . : ·</text>
        <text x="0" y="120">: · : . · · : * . · · . · : . · . : * / · · . + . · : · :</text>
        <text x="0" y="138">· : . + . · % · . · + : · · . / . · - . : + · : . / · . ·</text>
      </pattern>
      <rect width="100%" height="100%" fill="url(#agent-glyphs)" />
    </svg>
    <LandingAgentsField
      :prompt-a="build.prompt.text"
      :prompt-b="shop.prompt.text"
      :lattice-a="latticeA"
      :lattice-b="latticeB"
      :selection="selection"
      class="absolute inset-0 size-full transition-opacity duration-300"
      :class="live ? 'opacity-100' : 'opacity-0'"
      @ready="live = true"
      @typed="typed = $event"
      @pass="pass = $event"
      @search="search = $event"
    />

    <UContainer class="relative flex min-h-[calc(100svh-var(--ui-header-height))] flex-col">
      <div class="stage grid grow lg:grid-cols-2">
        <div data-calm class="copy">
          <div class="flex h-8 items-center gap-3 text-[13px]">
            <h1 class="flex items-center gap-2 font-medium text-highlighted">
              <UIcon name="i-custom-agents" class="size-4.5 text-primary" />
              Nuxt for agents
            </h1>
            <NuxtLink to="#webmcp" class="group relative inline-flex items-center gap-1.5 border-s border-accented ps-3 text-muted transition-colors after:absolute after:inset-x-0 after:-inset-y-3 hover:text-highlighted">
              Try WebMCP
              <UIcon name="i-lucide-arrow-right" class="size-3.5 motion-safe:transition-transform group-hover:translate-x-0.5" />
            </NuxtLink>
          </div>

          <p class="title font-heading font-semibold text-highlighted">
            Made for humans.<br>
            <span class="text-primary">Per<span class="ps-[0.04em] tracking-normal">fect</span> for agents.</span>
          </p>

          <p class="lede text-pretty text-muted">
            Your coding agent writes less setup code because Nuxt handles component imports and API types. Once you ship, agents can read your pages and use the tools you share.
          </p>

          <div class="ctas flex gap-2 sm:gap-3">
            <UButton
              to="#connect-your-agent"
              label="Connect your agent"
              trailing-icon="i-lucide-arrow-down"
              size="lg"
            />
            <UButton
              to="#first-try"
              label="See results"
              trailing-icon="i-lucide-arrow-down"
              :ui="{ trailingIcon: 'max-[360px]:hidden' }"
              color="neutral"
              variant="subtle"
              size="lg"
            />
          </div>
        </div>
        <div class="targets relative select-none" :class="live && 'opacity-0'">
          <LandingAgentsIsland
            v-for="(island, i) in islands"
            :key="i"
            :a="island.a"
            :b="island.b"
          />
        </div>
      </div>

      <div data-rail class="flex flex-col gap-1 border-t border-default py-2 font-mono sm:flex-row sm:items-center sm:justify-between sm:gap-2 sm:pt-3 sm:pb-5 lg:pt-4 lg:pb-8">
        <p class="flex min-h-10 gap-2 text-[13px]/5 text-highlighted md:min-h-0 md:text-sm" aria-hidden="true">
          <span class="text-green-700 dark:text-primary">›</span>
          <span v-if="live && typed !== scene.prompt.text">{{ typed }}<span class="caret" /></span>
          <span v-else>
            <span
              v-for="(part, i) in scene.prompt.parts"
              :key="i"
              class="motion-safe:transition-colors"
              :class="part.step && part.step <= search.started && (part.step <= search.found ? 'matched' : 'seeking')"
            >{{ part.text }}</span>
          </span>
        </p>
        <p class="sr-only">
          {{ scene.prompt.text }} {{ matches.join(', ') }}
        </p>
        <div class="-mx-2 flex shrink-0 items-center gap-1 text-[13px] sm:-mx-3 sm:text-xs" role="group" aria-label="Agent examples">
          <button
            v-for="(item, i) in scenes"
            :key="item.label"
            type="button"
            :aria-pressed="active === i"
            class="flex h-11 items-center gap-2 rounded-md px-2 text-muted transition-colors hover:bg-muted hover:text-highlighted focus-visible:outline-primary aria-pressed:text-highlighted max-lg:aria-pressed:bg-primary/6 sm:px-3 lg:h-10"
            @click="selection = { pass: i, replay: true }"
          >
            <UIcon :name="item.icon" class="size-4 transition-colors" :class="active === i && 'text-green-700 dark:text-primary'" />
            {{ item.label }}
          </button>
          <button
            type="button"
            :class="!live && 'invisible'"
            :aria-label="selection ? 'Play examples' : 'Pause examples'"
            class="ms-auto grid size-11 place-items-center rounded-md text-muted transition-colors hover:bg-muted hover:text-highlighted focus-visible:outline-primary motion-reduce:hidden sm:ms-1 lg:size-10"
            @click="selection = selection ? undefined : { pass, replay: false }"
          >
            <UIcon :name="selection ? 'i-lucide-play' : 'i-lucide-pause'" class="size-3.5" />
          </button>
        </div>
      </div>
    </UContainer>
  </section>
</template>

<style scoped>
.light .hero { --f-pri: #007a48; }
.stage { grid-template-rows: auto 1fr; }
.copy { container-type: inline-size; margin-top: 28px; max-width: 480px; }
.title { margin-top: 20px; font-size: min(11.7cqw, 52px); line-height: 1; letter-spacing: -0.025em; }
.lede { margin-top: 16px; max-width: 480px; color: var(--ui-text-toned); font-size: 15px; line-height: 1.5; }
.ctas { margin-top: 20px; }
.ctas > :deep(a) { height: 44px; }
.targets { min-height: 248px; }
.targets > :nth-child(1) { top: 9%; left: 4%; }
.targets > :nth-child(2) { top: calc(50% - 42px); right: 4%; }
.targets > :nth-child(3) { bottom: 9%; left: 10%; }

@media (width < 640px) {
  .ctas > :deep(a) { padding-inline: 8px; flex: auto; justify-content: center; }
}

@media (width < 640px) and (height < 760px) {
  .copy { margin-top: 8px; }
  .title { margin-top: 8px; font-size: min(11.7cqw, 39px); }
  .lede { margin-top: 10px; font-size: 14px; line-height: 1.4; }
  .ctas { margin-top: 12px; }
  .targets { min-height: 200px; }
  .targets > :nth-child(1) { top: 7%; left: 0; }
  .targets > :nth-child(2) { top: calc(50% - 56px); right: 0; }
  .targets > :nth-child(3) { bottom: 6%; }
}

@media (min-width: 640px) {
  .copy { margin-top: 32px; }
  .title { margin-top: 24px; font-size: min(11.7cqw, 56px); }
  .lede { margin-top: 20px; font-size: 18px; line-height: 1.6; }
  .ctas { margin-top: 28px; }
  .targets { min-height: 300px; }
  .targets > :nth-child(2) { top: calc(50% - 36px); }
}

@media (640px <= width < 1024px) and (height < 800px) {
  .stage { grid-template-columns: 55% 1fr; grid-template-rows: 1fr; }
  .copy { align-self: center; margin: 16px 0; }
  .title { margin-top: 12px; }
  .lede { margin-top: 12px; font-size: 15px; line-height: 1.45; }
  .ctas { margin-top: 16px; }
}

@media (min-width: 1024px) {
  .stage { grid-template-rows: 1fr; min-height: 560px; }
  .copy { align-self: center; margin: 48px 0 96px; max-width: none; }
  .title { margin-top: 32px; font-size: min(11.7cqw, 80px); line-height: 0.98; }
  .lede { margin-top: 28px; max-width: 500px; }
  .ctas { margin-top: 32px; }
  .ctas > :deep(a) { padding-inline: 16px; font-size: 15px; }
  .targets { min-height: 336px; }
  .targets > :nth-child(1) { top: 16%; left: 16%; }
  .targets > :nth-child(2) { top: 44%; right: 10%; }
  .targets > :nth-child(3) { top: 72%; bottom: auto; left: 8%; }
}

.poster {
  mask-image: linear-gradient(to bottom, transparent, #000 14%, #000 76%, transparent 90%);
}

.matched, .seeking { color: var(--f-pri); }
.seeking { background: color-mix(in srgb, var(--f-pri) 14%, transparent); }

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
