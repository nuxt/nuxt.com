<script setup lang="ts">
const ic = 'font-mono text-[0.9em] px-1.5 py-0.5 rounded-md bg-elevated border border-default text-highlighted'

// Split so the SFC parser never sees a closing script tag inside this block
const SCRIPT_END = '</' + 'script>'

const nuxtConfig = `export default defineNuxtConfig({
  experimental: {
    webmcp: true,
  },
})`

const indexVue = `<script setup lang="ts">
const { data: products } = await useFetch('/api/products')
const cart = useCart()

/**
 * Add one of a product to the cart.
 * Use when the user wants to buy something.
 * @tool
 */
function addToCart(sku: string) {
  cart.value.push(sku)
}
${SCRIPT_END}

<template>
  <button
    v-for="p in products"
    :key="p.sku"
    :disabled="!p.inStock"
    @click="addToCart(p.sku)"
  >
    Add {{ p.name }}
  </button>
</template>`

const productsVue = `<script setup lang="ts">
import { z } from 'zod'

const searchProducts = defineAgentTool({
  name: 'search_products',
  description: 'Find products by name.',
  input: z.object({ query: z.string() }),
  annotations: { readOnlyHint: true },
  execute: ({ query }, { signal }) =>
    $fetch('/api/products', { query: { q: query }, signal }),
})

useAgentTool(searchProducts)
${SCRIPT_END}`

const files = [
  { name: 'nuxt.config.ts', lang: 'ts', code: nuxtConfig, highlight: [3] },
  { name: 'app/pages/index.vue', lang: 'vue', code: indexVue, highlight: [8] },
  { name: 'app/pages/products.vue', lang: 'vue', code: productsVue, highlight: [] as number[] }
]

const active = ref(1)
const cartCount = ref(0)
const caller = ref<'you' | 'agent' | null>(null)

function addToCart(by: 'you' | 'agent' = 'you') {
  cartCount.value++
  caller.value = by
}

// An agent cursor visits the card while it is on screen and calls the same tool.
const card = ref<HTMLElement>()
const btn = ref<HTMLElement>()
const cur = reactive({ x: 0, y: 0, on: false, press: false, fast: false })
let timers: ReturnType<typeof setTimeout>[] = []
let io: IntersectionObserver | undefined
let visible = false

const wait = (ms: number) => new Promise<void>(r => timers.push(setTimeout(r, ms)))

async function visit() {
  if (!visible || !card.value || !btn.value) return
  const c = card.value.getBoundingClientRect()
  const b = btn.value.getBoundingClientRect()
  cur.fast = true
  cur.x = c.width + 56
  cur.y = 24
  await wait(40)
  cur.fast = false
  cur.on = true
  cur.x = b.left - c.left + b.width * 0.62
  cur.y = b.top - c.top + b.height * 0.55
  await wait(1100)
  cur.press = true
  await wait(160)
  addToCart('agent')
  cur.press = false
  await wait(700)
  cur.x = c.width + 40
  cur.y = c.height + 24
  cur.on = false
  await wait(2600)
  visit()
}

onMounted(() => {
  if (!card.value || window.matchMedia('(prefers-reduced-motion: reduce)').matches) return
  io = new IntersectionObserver(([e]) => {
    const was = visible
    visible = !!e?.isIntersecting
    if (visible && !was) visit()
    if (!visible) {
      timers.forEach(clearTimeout)
      timers = []
      cur.on = false
    }
  }, { threshold: 0.7 })
  io.observe(card.value)
})
onBeforeUnmount(() => {
  io?.disconnect()
  timers.forEach(clearTimeout)
})
</script>

<template>
  <AgentsLabH4Section
    id="webmcp"
    label="webmcp"
    title="WebMCP built in"
    lede="A proposed browser API that lets a page offer tools to agents in the browser."
    badge="experimental"
    left-label="The user clicks"
    right-label="The agent calls"
  >
    <template #left>
      <div class="flex flex-col gap-8">
        <!-- The hero's card, as real HTML; an agent cursor visits it -->
        <div ref="card" class="relative w-full max-w-[374px]">
          <div class="h4-card rounded-xl border border-default bg-[var(--seam-surface)] p-1.5">
            <div class="product relative h-[148px] overflow-hidden rounded-[6px]">
              <svg
                viewBox="0 0 356 148"
                class="absolute inset-0 size-full"
                aria-hidden="true"
              >
                <ellipse cx="178" cy="122" rx="54" ry="5" class="shadow-ell" />
                <path d="M146 44 L162 34 Q178 44 194 34 L210 44 L226 64 L212 72 L206 64 L206 116 L150 116 L150 64 L144 72 L130 64 Z" class="shirt" />
                <path d="M162 34 Q178 52 194 34" class="collar" />
                <path d="M178 46 L178 116" class="placket" />
              </svg>
            </div>
            <div class="flex items-end justify-between px-2 pt-4">
              <div>
                <p class="text-[15px]/5 font-medium text-highlighted">
                  Linen shirt
                </p>
                <p class="mt-1 text-[13px]/5 text-muted">
                  €49 · In stock
                </p>
              </div>
              <span class="inline-flex h-6 items-center gap-1.5 rounded-full bg-elevated px-2.5 font-mono text-[11px]/none text-muted tabular-nums" aria-live="polite">
                <UIcon name="i-lucide-shopping-bag" class="size-3" />
                <span class="inline-block min-w-[2ch] text-highlighted">{{ cartCount }}</span>
              </span>
            </div>
            <div ref="btn" class="mt-4">
              <UButton
                label="Add to cart"
                block
                size="lg"
                class="rounded-[6px] transition-transform"
                :class="cur.press && 'scale-[0.98] brightness-95'"
                @click="addToCart('you')"
              />
            </div>
            <div class="mt-2 flex h-8 items-center justify-between rounded-[6px] bg-muted/60 px-2.5 font-mono text-[11px]/none">
              <span class="text-dimmed">
                <span class="text-primary">→</span> addToCart(<span class="text-highlighted">"LS-01"</span>)
              </span>
              <span class="text-dimmed">
                <template v-if="caller">by <span :class="caller === 'agent' ? 'text-primary' : 'text-highlighted'">{{ caller }}</span></template>
                <template v-else>waiting</template>
              </span>
            </div>
          </div>

          <div
            aria-hidden="true"
            class="agent-cursor pointer-events-none absolute top-0 left-0"
            :class="{ on: cur.on, press: cur.press, fast: cur.fast }"
            :style="{ transform: `translate(${cur.x}px, ${cur.y}px)` }"
          >
            <svg width="22" height="22" viewBox="0 0 22 22" class="arrow">
              <path d="M3.5 2.5 L18 10.2 L11.2 11.8 L8 18.5 Z" />
            </svg>
            <span class="pill font-mono">agent</span>
          </div>
        </div>

        <div class="flex max-w-[52ch] flex-col gap-4">
          <p class="text-[15px]/[1.65] text-default">
            Since Nuxt 4.7, tag a function with <code :class="ic">@tool</code> and an agent can call it wherever a user could click it. For other tools, use <code :class="ic">defineAgentTool()</code>.
          </p>
          <UButton
            to="/docs/guide/ai/webmcp"
            label="WebMCP docs"
            variant="link"
            trailing-icon="i-lucide-arrow-right"
            class="self-start px-0 min-h-11 text-[15px]"
          />
        </div>
      </div>
    </template>

    <template #right>
      <div class="flex min-w-0 flex-col gap-3">
        <div
          role="tablist"
          aria-label="WebMCP example files"
          class="flex max-w-full gap-1 overflow-x-auto rounded-[10px] border border-default bg-muted/40 p-1"
        >
          <button
            v-for="(file, i) in files"
            :id="`webmcp-tab-${i}`"
            :key="file.name"
            type="button"
            role="tab"
            :aria-selected="active === i"
            :aria-controls="`webmcp-panel-${i}`"
            class="shrink-0 rounded-md px-3 py-1.5 font-mono text-xs transition-colors focus-visible:outline-2 focus-visible:outline-primary"
            :class="active === i ? 'bg-default text-highlighted shadow-xs ring-1 ring-default' : 'text-muted hover:text-highlighted'"
            @click="active = i"
          >
            {{ file.name }}
          </button>
        </div>

        <!-- Grid stack: all panels occupy the same cell, the tallest sets the height -->
        <div class="grid min-w-0">
          <div
            v-for="(file, i) in files"
            :id="`webmcp-panel-${i}`"
            :key="file.name"
            role="tabpanel"
            :aria-labelledby="`webmcp-tab-${i}`"
            :aria-hidden="active !== i"
            :inert="active !== i"
            class="min-w-0 [grid-area:1/1]"
            :class="active === i ? 'visible' : 'invisible'"
          >
            <AgentsLabH4Code
              :code="file.code"
              :lang="file.lang"
              :filename="file.name"
              :highlight="file.highlight"
              line-numbers
              copy
            />
          </div>
        </div>
      </div>
    </template>
  </AgentsLabH4Section>
</template>

<style scoped>
.product {
  background: radial-gradient(120% 90% at 50% 0%, var(--seam-img-1), var(--seam-img-2));
}

.shirt { fill: var(--seam-surface); stroke: var(--seam-ink-3); stroke-width: 1.25; stroke-linejoin: round; }
.collar, .placket { fill: none; stroke: var(--seam-ink-3); stroke-width: 1.25; stroke-linecap: round; }
.placket { stroke-dasharray: 0.5 9; stroke-width: 2.5; }
.shadow-ell { fill: var(--seam-ink-3); opacity: 0.5; }

.agent-cursor {
  opacity: 0;
  transition: transform 1.05s cubic-bezier(0.65, 0, 0.25, 1), opacity 0.3s ease;
  will-change: transform;
}

.agent-cursor.on { opacity: 1; }
.agent-cursor.fast { transition: none; }

.arrow {
  display: block;
  margin: -3px 0 0 -3px;
  transition: transform 0.12s ease;
  filter: drop-shadow(0 2px 3px rgb(0 0 0 / 0.3));
}

.arrow path {
  fill: var(--ui-primary);
  stroke: var(--ui-bg);
  stroke-width: 1.5;
  stroke-linejoin: round;
}

.press .arrow { transform: scale(0.86); }

.pill {
  position: absolute;
  top: 16px;
  left: 14px;
  display: inline-flex;
  height: 20px;
  align-items: center;
  padding: 0 8px;
  border-radius: 999px;
  background: var(--ui-primary);
  color: var(--seam-on-primary);
  font-size: 10px;
  line-height: 1;
  letter-spacing: 0.04em;
  white-space: nowrap;
}
</style>
