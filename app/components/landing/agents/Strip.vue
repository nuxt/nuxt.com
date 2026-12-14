<script setup lang="ts">
interface Card {
  p: typeof agentShopProducts[number]
  x: number
  y: number
  w: number
  h: number
  img: { x: number, y: number, w: number, h: number, cx: number, cy: number }
  nameY: number
  priceY: number
  btn: { x: number, y: number, w: number, h: number, cy: number }
}

interface Layout {
  key: string
  w: number
  h: number
  show: string
  mono: number
  nameSize: number
  smallSize: number
  cards: Card[]
}

function buildCards(xs: number[], w: number, y: number, h: number, imgH: number, nameDy: number, priceDy: number, btnDy: number): Card[] {
  return agentShopProducts.slice(0, xs.length).map((p, i) => {
    const x = xs[i] ?? 0
    const ix = x + 12
    const iy = y + 12
    const iw = w - 24
    return {
      p,
      x,
      y,
      w,
      h,
      img: { x: ix, y: iy, w: iw, h: imgH, cx: ix + iw / 2, cy: iy + imgH / 2 },
      nameY: y + nameDy,
      priceY: y + priceDy,
      btn: { x: ix, y: y + btnDy, w: iw, h: 36, cy: y + btnDy + 18 }
    }
  })
}

const layouts: Layout[] = [
  {
    key: 'sd',
    w: 1200,
    h: 296,
    show: 'hidden md:block',
    mono: 13,
    nameSize: 15,
    smallSize: 13,
    cards: buildCards([40, 421, 802], 358, 16, 264, 140, 176, 198, 214)
  },
  {
    key: 'sm',
    w: 360,
    h: 300,
    show: 'md:hidden',
    mono: 12,
    nameSize: 14,
    smallSize: 12,
    cards: buildCards([24], 312, 14, 272, 148, 186, 208, 224)
  }
]

const example = agentShopProducts[0]!
const descriptionId = useId()

// The seam is a before/after handle: it sweeps once when the strip scrolls in,
// then follows the pointer or the arrow keys.
const pos = ref(50)
const root = ref<HTMLElement>()
const dragging = ref(false)
let raf = 0
let io: IntersectionObserver | undefined

function sweep() {
  if (window.matchMedia('(prefers-reduced-motion: reduce)').matches) return
  const t0 = performance.now()
  const step = (t: number) => {
    const k = Math.min((t - t0) / 2600, 1)
    // 50 → 22 → 72 → 50, eased
    const e = 0.5 - Math.cos(k * Math.PI) / 2
    pos.value = 50 + Math.sin(e * Math.PI * 2) * -26
    if (k < 1 && !dragging.value) raf = requestAnimationFrame(step)
  }
  raf = requestAnimationFrame(step)
}

onMounted(() => {
  if (!root.value) return
  io = new IntersectionObserver(([e]) => {
    if (!e?.isIntersecting) return
    io?.disconnect()
    sweep()
  }, { threshold: 0.6 })
  io.observe(root.value)
})
onBeforeUnmount(() => {
  io?.disconnect()
  cancelAnimationFrame(raf)
})

function move(e: PointerEvent) {
  const panel = (e.currentTarget as HTMLElement).getBoundingClientRect()
  pos.value = Math.min(96, Math.max(4, ((e.clientX - panel.left) / panel.width) * 100))
}

function down(e: PointerEvent) {
  cancelAnimationFrame(raf)
  dragging.value = true
  ;(e.currentTarget as HTMLElement).setPointerCapture(e.pointerId)
  move(e)
}

function key(e: KeyboardEvent) {
  const d = e.key === 'ArrowLeft' ? -4 : e.key === 'ArrowRight' ? 4 : 0
  if (!d) return
  e.preventDefault()
  cancelAnimationFrame(raf)
  pos.value = Math.min(96, Math.max(4, pos.value + d))
}
</script>

<template>
  <div ref="root" class="seam-tokens relative" :style="{ '--x': `${pos}%` }">
    <p :id="descriptionId" class="sr-only">
      A shopper sees “{{ example.name }}” for {{ example.price }}, marked “In stock”, with an “Add to cart” button.
      An agent reads the same name and price in Markdown, sees inStock: true and can call addToCart with SKU {{ example.sku }}.
    </p>
    <div
      v-for="l in layouts"
      :key="l.key"
      role="group"
      aria-label="Product cards for people on the left and agents on the right. Drag the handle or use the arrow keys to compare."
      class="relative w-full touch-pan-y overflow-hidden select-none"
      :class="[l.show, dragging ? 'cursor-grabbing' : 'cursor-ew-resize']"
      :style="{ aspectRatio: `${l.w} / ${l.h}` }"
      @pointerdown="down"
      @pointermove="dragging && move($event)"
      @pointerup="dragging = false"
      @pointercancel="dragging = false"
    >
      <div class="layer-a absolute inset-0">
        <svg
          :viewBox="`0 0 ${l.w} ${l.h}`"
          class="absolute inset-0 block size-full"
          aria-hidden="true"
        >
          <defs>
            <linearGradient
              :id="`${l.key}-img`"
              x1="0"
              y1="0"
              x2="0.55"
              y2="1"
            >
              <stop offset="0" class="s1" />
              <stop offset="1" class="s2" />
            </linearGradient>
          </defs>
          <g v-for="c in l.cards" :key="c.p.sku">
            <rect
              :x="c.x"
              :y="c.y"
              :width="c.w"
              :height="c.h"
              rx="12"
              class="surf"
            />
            <rect
              :x="c.img.x"
              :y="c.img.y"
              :width="c.img.w"
              :height="c.img.h"
              rx="8"
              :fill="`url(#${l.key}-img)`"
            />
            <g :transform="`translate(${c.img.cx - 54} ${c.img.cy - 56}) scale(0.9)`">
              <ellipse cx="60" cy="104" rx="34" ry="3.5" class="ell" />
              <path :d="c.p.art.fill" class="art" />
              <path v-for="d in c.p.art.lines" :key="d" :d="d" class="art-line" />
            </g>
            <text
              :x="c.img.x"
              :y="c.nameY"
              :font-size="l.nameSize"
              font-weight="500"
              class="f-s i1"
              v-text="c.p.name"
            />
            <text
              :x="c.img.x"
              :y="c.priceY"
              :font-size="l.smallSize"
              class="f-s i2"
              v-text="c.p.price"
            />
            <text
              :x="c.img.x + c.img.w"
              :y="c.priceY"
              :font-size="l.smallSize"
              text-anchor="end"
              class="f-s i2"
              v-text="'In stock'"
            />
            <rect
              :x="c.btn.x"
              :y="c.btn.y"
              :width="c.btn.w"
              :height="c.btn.h"
              rx="8"
              class="btn"
            />
            <text
              :x="c.btn.x + c.btn.w / 2"
              :y="c.btn.cy + 4.5"
              font-size="13"
              font-weight="600"
              text-anchor="middle"
              class="f-s onp"
              v-text="'Add to cart'"
            />
          </g>
        </svg>
      </div>

      <div class="layer-b absolute inset-0">
        <svg
          :viewBox="`0 0 ${l.w} ${l.h}`"
          class="absolute inset-0 block size-full"
          aria-hidden="true"
        >
          <g v-for="c in l.cards" :key="c.p.sku">
            <rect
              :x="c.x"
              :y="c.y"
              :width="c.w"
              :height="c.h"
              rx="12"
              class="read"
            />
            <rect
              :x="c.img.x"
              :y="c.img.y"
              :width="c.img.w"
              :height="c.img.h"
              rx="8"
              class="read-img"
            />
            <text :x="c.img.cx" :y="c.img.cy + 4" :font-size="l.mono" text-anchor="middle" class="f-m"><tspan class="i2" v-text="'!['" /><tspan class="i1" v-text="c.p.name" /><tspan class="i2" v-text="`](/${c.p.file})`" /></text>
            <text :x="c.img.x" :y="c.nameY" :font-size="l.mono" class="f-m"><tspan class="acc" v-text="'## '" /><tspan class="i1" v-text="c.p.name" /></text>
            <text
              :x="c.img.x"
              :y="c.priceY"
              :font-size="l.mono"
              class="f-m i2"
              v-text="`price: ${c.p.price}`"
            />
            <text
              :x="c.img.x + c.img.w"
              :y="c.priceY"
              :font-size="l.mono"
              text-anchor="end"
              class="f-m i2"
              v-text="'inStock: true'"
            />
            <rect
              :x="c.btn.x"
              :y="c.btn.y"
              :width="c.btn.w"
              :height="c.btn.h"
              rx="6"
              class="tool"
            />
            <text :x="c.btn.x + 12" :y="c.btn.cy + l.mono * 0.35" :font-size="l.mono" class="f-m"><tspan class="acc" v-text="'→ tool '" /><tspan class="i1" v-text="'addToCart'" /><tspan class="i2" v-text="`(sku: &quot;${c.p.sku}&quot;)`" /></text>
          </g>
        </svg>
      </div>

      <div class="seam pointer-events-none absolute inset-y-0 w-px" aria-hidden="true" />
      <button
        type="button"
        role="slider"
        aria-label="Compare the human and agent views"
        :aria-describedby="descriptionId"
        aria-valuemin="4"
        aria-valuemax="96"
        :aria-valuenow="Math.round(pos)"
        class="knob absolute top-1/2 grid size-11 -translate-1/2 place-items-center rounded-full border border-primary/40 bg-default text-primary focus-visible:outline-2 focus-visible:outline-offset-2 focus-visible:outline-primary md:size-9"
        @keydown="key"
      >
        <UIcon name="i-lucide-chevrons-left-right" class="size-4" />
      </button>
    </div>
  </div>
</template>

<style scoped>
.seam-tokens {
  --seam-surface: #ffffff;
  --seam-line: #e4e4e7;
  --seam-ink-1: #18181b;
  --seam-ink-2: #52525b;
  --seam-ink-3: #d4d4d8;
  --seam-on-primary: #0a0a0a;
  --seam-accent: #16a34a;
  --seam-img-1: #f4f4f5;
  --seam-img-2: #e4e4e7;
  --seam-art: #a1a1aa;
}

.dark .seam-tokens {
  --seam-surface: #121214;
  --seam-line: #26262b;
  --seam-ink-1: #fafafa;
  --seam-ink-2: #a1a1aa;
  --seam-ink-3: #3f3f46;
  --seam-on-primary: #0a0a0a;
  --seam-accent: var(--ui-primary);
  --seam-img-1: #1c1c20;
  --seam-img-2: #27272a;
  --seam-art: #52525b;
}

.layer-a { clip-path: inset(0 calc(100% - var(--x)) 0 0); }

.layer-b { clip-path: inset(0 0 0 var(--x)); }

.seam {
  left: var(--x);
  background: linear-gradient(to bottom, transparent, var(--ui-primary) 18%, var(--ui-primary) 82%, transparent);
}

.knob {
  left: clamp(26px, var(--x), 100% - 26px);
  box-shadow: 0 0 0 4px var(--ui-bg), 0 6px 16px -6px rgb(0 0 0 / 0.35);
}

.f-s { font-family: var(--font-sans, ui-sans-serif, system-ui, sans-serif); }
.f-m {
  font-family: var(--font-mono, ui-monospace, monospace);
  font-variant-ligatures: none;
  white-space: pre;
}

.i1 { fill: var(--seam-ink-1); }
.i2 { fill: var(--seam-ink-2); }
.acc { fill: var(--seam-accent); }
.onp { fill: var(--seam-on-primary); }
.btn { fill: var(--ui-primary); }
.s1 { stop-color: var(--seam-img-1); }
.s2 { stop-color: var(--seam-img-2); }
.art { fill: var(--seam-surface); stroke: var(--seam-art); stroke-width: 1.4; stroke-linejoin: round; }
.art-line { fill: none; stroke: var(--seam-art); stroke-width: 1.4; stroke-linecap: round; stroke-linejoin: round; }
.ell { fill: var(--seam-ink-3); opacity: 0.6; }

.surf, .read {
  fill: none;
  stroke: var(--seam-line);
  vector-effect: non-scaling-stroke;
}

.read-img {
  fill: color-mix(in oklab, var(--seam-img-2) 35%, transparent);
  vector-effect: non-scaling-stroke;
}

.tool {
  fill: color-mix(in oklab, var(--ui-primary) 10%, transparent);
  stroke: color-mix(in oklab, var(--ui-primary) 45%, transparent);
  vector-effect: non-scaling-stroke;
}
</style>
