<script setup lang="ts">
// A product page in a browser window. An agent cursor picks a size and adds the
// shirt to the cart: the same two functions the buttons call, registered as tools.
// Each click changes the page and lands in the navigator.modelContext log.
const sizes = ['S', 'M', 'L']
const size = ref('S')
const cart = ref(0)
const log = ref<{ by: 'you' | 'agent', n: number, tool: string, arg: string }[]>([])
let n = 0

// The tools this page registers: the same functions its buttons call
const tools = [
  { name: 'selectSize', args: 'size' },
  { name: 'addToCart', args: 'size' }
]

function record(by: 'you' | 'agent', tool: string, arg: string) {
  log.value = [{ by, n: ++n, tool, arg }, ...log.value].slice(0, 2)
}

function selectSize(s: string, by: 'you' | 'agent') {
  size.value = s
  record(by, 'selectSize', s)
}

function addToCart(by: 'you' | 'agent') {
  cart.value++
  record(by, 'addToCart', size.value)
}

const root = ref<HTMLElement>()
const btn = ref<HTMLElement>()
const sizeEls = ref<HTMLElement[]>([])
const visible = useElementVisibility(root, { threshold: 0.5 })
const cur = reactive({ x: 0, y: 0, on: false, press: false, fast: false })
let timers: ReturnType<typeof setTimeout>[] = []
const wait = (ms: number) => new Promise<void>(r => timers.push(setTimeout(r, ms)))

// Point the arrow's tip at the middle of an element, in root coordinates
function aim(el: HTMLElement) {
  const c = root.value!.getBoundingClientRect()
  const b = el.getBoundingClientRect()
  cur.x = b.left - c.left + b.width / 2
  cur.y = b.top - c.top + b.height / 2
}

async function click() {
  cur.press = true
  await wait(140)
  cur.press = false
}

async function visit() {
  const m = sizeEls.value[1]
  if (!visible.value || !root.value || !btn.value || !m) return
  const c = root.value.getBoundingClientRect()
  size.value = 'S'
  cur.fast = true
  cur.x = c.width + 40
  cur.y = 60
  await wait(40)
  cur.fast = false
  cur.on = true
  aim(m)
  await wait(1100)
  await click()
  selectSize('M', 'agent')
  await wait(500)
  aim(btn.value)
  await wait(1000)
  await click()
  addToCart('agent')
  await wait(700)
  cur.x = c.width + 40
  cur.y = c.height - 40
  cur.on = false
  await wait(3200)
  visit()
}

watch(visible, (v) => {
  timers.forEach(clearTimeout)
  timers = []
  cur.on = false
  if (v && !window.matchMedia('(prefers-reduced-motion: reduce)').matches) visit()
})
onBeforeUnmount(() => timers.forEach(clearTimeout))
</script>

<template>
  <div ref="root" class="relative flex flex-col gap-3 overflow-x-clip pt-10 lg:flex-row lg:justify-end">
    <!-- browser window -->
    <div class="win min-w-0 flex-1 rounded-xl border border-(--hair) lg:max-w-[640px]">
      <div class="flex h-10 items-center gap-3 border-b border-(--hair) px-3.5">
        <span class="flex gap-1.5" aria-hidden="true">
          <span class="size-2.5 rounded-full bg-(--ui-border-accented)" />
          <span class="size-2.5 rounded-full bg-(--ui-border-accented)" />
          <span class="size-2.5 rounded-full bg-(--ui-border-accented)" />
        </span>
        <span class="inline-flex h-6 min-w-0 items-center gap-1.5 rounded-[6px] bg-elevated px-2.5 font-mono text-[11px]/none text-dimmed">
          <UIcon name="i-lucide-lock" class="size-3 shrink-0" />
          <span class="truncate">shop.example/products/linen-shirt</span>
        </span>
      </div>
      <div class="flex gap-4 p-3 sm:gap-5 sm:p-4">
        <div class="product grid size-[128px] shrink-0 place-items-center rounded-[8px] sm:size-[176px]">
          <svg viewBox="0 0 120 120" class="size-[92px] sm:size-[120px]" aria-hidden="true">
            <ellipse cx="60" cy="104" rx="34" ry="3.5" class="shadow-ell" />
            <path d="M38 30 L50 22 Q60 30 70 22 L82 30 L94 46 L84 52 L80 46 L80 96 L40 96 L40 46 L36 52 L26 46 Z" class="shirt" />
            <path d="M50 22 Q60 36 70 22" class="collar" />
            <path d="M60 32 L60 96" class="placket" />
          </svg>
        </div>
        <div class="flex min-w-0 flex-1 flex-col pt-1">
          <p class="text-[17px]/6 font-medium text-highlighted">
            Linen shirt
          </p>
          <p class="mt-1 text-[13px]/5 text-muted">
            €49 · In stock
          </p>
          <div class="mt-4 flex gap-1.5">
            <button
              v-for="s in sizes"
              ref="sizeEls"
              :key="s"
              type="button"
              :aria-pressed="size === s"
              class="grid size-8 place-items-center rounded-[7px] border font-mono text-[11px] transition-[color,border-color,transform] duration-300"
              :class="[size === s ? 'border-primary/60 text-highlighted' : 'border-(--hair) text-dimmed', cur.press && cur.on && size !== 'M' && s === 'M' && 'scale-[0.94]']"
              @click="selectSize(s, 'you')"
            >
              {{ s }}
            </button>
          </div>
          <div class="mt-auto pt-3">
            <button
              ref="btn"
              type="button"
              class="inline-flex h-9 w-full max-w-[200px] items-center justify-center gap-2 rounded-[8px] bg-primary text-[13px] font-medium text-(--seam-on-primary) transition-transform"
              :class="cur.press && cur.on && size === 'M' && 'scale-[0.97]'"
              @click="addToCart('you')"
            >
              Add to cart
              <span class="inline-flex h-5 min-w-5 items-center justify-center rounded-full bg-black/15 px-1.5 font-mono text-[10px] tabular-nums">{{ cart }}</span>
            </button>
          </div>
        </div>
      </div>
    </div>

    <!-- agent cursor -->
    <div
      aria-hidden="true"
      class="agent-cursor pointer-events-none absolute top-0 left-0 z-10"
      :class="{ on: cur.on, press: cur.press, fast: cur.fast }"
      :style="{ transform: `translate(${cur.x}px, ${cur.y}px)` }"
    >
      <svg width="20" height="20" viewBox="0 0 20 20" class="arrow">
        <path d="M3 2 L17 9.4 L10.4 11 L7.4 17.5 Z" />
      </svg>
      <span class="pill font-mono">agent</span>
    </div>

    <!-- what the page exposes, then the calls as they happen -->
    <div class="log flex flex-col rounded-xl border border-(--hair) p-1.5 lg:w-[264px] lg:shrink-0" aria-live="polite">
      <p class="flex h-7 items-center justify-between px-2 font-mono text-[10px]/none tracking-[0.08em] text-dimmed uppercase">
        navigator.modelContext
        <span class="size-1.5 rounded-full bg-primary" />
      </p>
      <ul class="flex flex-col font-mono text-[11px]/none">
        <li v-for="t in tools" :key="t.name" class="flex h-7 items-center gap-2 px-2">
          <UIcon name="i-lucide-wrench" class="size-3 shrink-0 text-dimmed" />
          <span class="text-highlighted">{{ t.name }}</span><span class="truncate text-dimmed">({{ t.args }})</span>
        </li>
      </ul>
      <p class="mt-1.5 flex h-7 items-center border-t border-(--hair) px-2 pt-1.5 font-mono text-[10px]/none tracking-[0.08em] text-dimmed uppercase">
        Calls
      </p>
      <TransitionGroup tag="ul" name="row" class="relative flex h-[68px] flex-col gap-1">
        <li v-for="e in log" :key="e.n" class="flex h-8 shrink-0 items-center justify-between rounded-[6px] bg-elevated/60 px-2 font-mono text-[11px]/none">
          <span class="truncate text-muted"><span class="text-primary">→</span> {{ e.tool }}<span class="text-dimmed">(size: "{{ e.arg }}")</span></span>
          <span :class="e.by === 'agent' ? 'text-primary' : 'text-highlighted'">{{ e.by }}</span>
        </li>
        <li v-if="!log.length" key="empty" class="flex h-8 items-center px-2 font-mono text-[11px]/none text-dimmed">
          waiting for a call
        </li>
      </TransitionGroup>
    </div>
  </div>
</template>

<style scoped>
.win, .log {
  background: var(--ui-bg);
  box-shadow: 0 1px 2px rgb(0 0 0 / 0.05), 0 24px 48px -28px rgb(0 0 0 / 0.35);
}

:global(.dark) .win,
:global(.dark) .log {
  background: var(--ui-bg-muted);
  box-shadow: inset 0 1px 0 rgb(255 255 255 / 0.04), 0 24px 48px -24px rgb(0 0 0 / 0.9);
}

.product { background: radial-gradient(120% 90% at 50% 0%, var(--seam-img-1), var(--seam-img-2)); }
.shirt { fill: var(--seam-surface); stroke: var(--seam-ink-3); stroke-width: 1.25; stroke-linejoin: round; }
.collar, .placket { fill: none; stroke: var(--seam-ink-3); stroke-width: 1.25; stroke-linecap: round; }
.placket { stroke-dasharray: 0.5 8; stroke-width: 2.5; }
.shadow-ell { fill: var(--seam-ink-3); opacity: 0.5; }

.agent-cursor {
  opacity: 0;
  transition: transform 1.1s cubic-bezier(0.65, 0, 0.25, 1), opacity 0.3s ease;
  will-change: transform;
}

.agent-cursor.on { opacity: 1; }
.agent-cursor.fast { transition: none; }

.arrow {
  display: block;
  margin: -2px 0 0 -2px;
  transition: transform 0.12s ease;
  filter: drop-shadow(0 2px 3px rgb(0 0 0 / 0.3));
}

.arrow path { fill: var(--ui-primary); stroke: var(--ui-bg); stroke-width: 1.5; stroke-linejoin: round; }
.press .arrow { transform: scale(0.86); }

/* The label sits to the right of the arrow so it never covers what it clicks */
.pill {
  position: absolute;
  top: 2px;
  left: 22px;
  display: inline-flex;
  height: 20px;
  align-items: center;
  padding: 0 8px;
  border-radius: 999px;
  background: var(--ui-primary);
  color: var(--seam-on-primary);
  font-size: 10px;
  line-height: 1;
  white-space: nowrap;
}

.row-enter-from { opacity: 0; transform: translateY(-6px); }
.row-enter-active, .row-move { transition: all 0.35s cubic-bezier(0.2, 0.8, 0.2, 1); }
.row-leave-active { position: absolute; opacity: 0; transition: opacity 0.2s; }
</style>
