<script setup lang="ts">
// A tool's life in three beats: the file is written in server/mcp/tools, the tool
// shows up in tools/list, and an agent calls it. The wire is measured from the two
// cards, so it stays attached at every width (side by side, or stacked on mobile).
const code: [string, string][][] = [
  [['k', 'export default '], ['f', 'defineMcpTool'], ['p', '({']],
  [['p', '  description: '], ['s', '\'Search the catalog\''], ['p', ',']],
  [['p', '  inputSchema: { query: '], ['f', 'z.string'], ['p', '() },']],
  [['p', '  handler: ({ query }) => '], ['f', 'searchProducts'], ['p', '(query)']],
  [['p', '})']]
]
const existing = ['get-order', 'list-categories']

const TICKS = 13
const tick = ref(TICKS - 2)
const lines = computed(() => Math.min(tick.value + 1, code.length))
const wired = computed(() => tick.value >= 5)
const listed = computed(() => tick.value >= 6)
const called = computed(() => tick.value >= 8)
const resetting = computed(() => tick.value === TICKS - 1)

const root = ref<HTMLElement>()
const editor = ref<HTMLElement>()
const target = ref<HTMLElement>()
const visible = useElementVisibility(root, { threshold: 0.4 })
let timer: ReturnType<typeof setInterval> | undefined

watch(visible, (v) => {
  clearInterval(timer)
  if (!v || window.matchMedia('(prefers-reduced-motion: reduce)').matches) return
  tick.value = 0
  timer = setInterval(() => (tick.value = (tick.value + 1) % TICKS), 650)
})
onBeforeUnmount(() => clearInterval(timer))

// Wire from the editor to the new tool's row, in root coordinates
const wire = ref<{ d: string, a: [number, number], b: [number, number] }>()
function measure() {
  if (!root.value || !editor.value || !target.value) return
  const o = root.value.getBoundingClientRect()
  const e = editor.value.getBoundingClientRect()
  const t = target.value.getBoundingClientRect()
  if (t.left >= e.right) {
    // side by side: from the editor's right edge at its first code line to the row's left edge
    const a: [number, number] = [e.right - o.left, e.top - o.top + 36 + 14 + 9]
    const b: [number, number] = [target.value.closest('.node')!.getBoundingClientRect().left - o.left, t.top - o.top + t.height / 2]
    const mx = (a[0] + b[0]) / 2
    wire.value = { d: `M ${a[0]} ${a[1]} C ${mx} ${a[1]}, ${mx} ${b[1]}, ${b[0]} ${b[1]}`, a, b }
  } else {
    // stacked: straight down from the editor to the list
    const x = e.left - o.left + 28
    const a: [number, number] = [x, e.bottom - o.top]
    const b: [number, number] = [x, target.value.closest('.node')!.getBoundingClientRect().top - o.top]
    wire.value = { d: `M ${x} ${a[1]} L ${x} ${b[1]}`, a, b }
  }
}
useResizeObserver(root, measure)
onMounted(measure)
</script>

<template>
  <div ref="root" class="relative pt-10" aria-hidden="true">
    <svg v-if="wire" class="pointer-events-none absolute inset-0 size-full overflow-visible">
      <path :d="wire.d" class="wire" />
      <path :key="`flow-${wired}`" :d="wire.d" pathLength="100" class="flow" :class="{ run: wired && !listed }" />
      <circle :cx="wire.a[0]" :cy="wire.a[1]" r="2.5" class="port" :class="{ on: wired }" />
      <circle :cx="wire.b[0]" :cy="wire.b[1]" r="2.5" class="port" :class="{ on: listed }" />
    </svg>

    <div class="grid gap-6 sm:grid-cols-[minmax(0,1fr)_216px] sm:items-start sm:gap-12">
      <!-- the file -->
      <div ref="editor" class="node relative overflow-hidden transition-opacity duration-300" :class="resetting && 'opacity-60'">
        <div class="flex h-9 items-center gap-2 border-b border-(--hair) px-3.5 font-mono text-[11px]/none text-dimmed">
          <UIcon name="i-lucide-file-code" class="size-3.5 shrink-0" />
          <span class="truncate">server/mcp/tools/<span class="text-highlighted">search-products.ts</span></span>
        </div>
        <pre class="m-0 overflow-hidden px-3.5 py-3.5 font-mono text-[11.5px]/[18px]"><span
          v-for="(l, i) in code"
          :key="i"
          class="block whitespace-pre transition-opacity duration-200"
          :class="i < lines && !resetting ? 'opacity-100' : 'opacity-0'"
        ><span v-for="(t, j) in l" :key="j" :class="`c-${t[0]}`">{{ t[1] }}</span></span></pre>
      </div>

      <!-- what an agent sees -->
      <div class="node p-1.5">
        <p class="flex h-7 items-center justify-between px-2 font-mono text-[10px]/none tracking-[0.08em] text-dimmed uppercase">
          tools/list
          <span class="size-1.5 rounded-full bg-primary" />
        </p>
        <ul class="flex flex-col gap-1 font-mono text-[11.5px]/none">
          <li v-for="t in existing" :key="t" class="flex h-8 items-center gap-2 px-2 text-muted">
            <UIcon name="i-lucide-wrench" class="size-3.5 shrink-0 text-dimmed" />
            {{ t }}
          </li>
          <li
            ref="target"
            class="flex h-8 items-center gap-2 rounded-[6px] px-2 transition-all duration-500"
            :class="listed && !resetting ? 'bg-primary/10 text-primary opacity-100' : 'translate-x-1 opacity-0'"
          >
            <UIcon name="i-lucide-wrench" class="size-3.5 shrink-0" />
            search-products
          </li>
        </ul>
        <div class="mt-1.5 border-t border-(--hair) px-2 pt-2 pb-1 font-mono text-[11px]/[16px] transition-opacity duration-500" :class="called && !resetting ? 'opacity-100' : 'opacity-0'">
          <p class="text-dimmed">
            <span class="text-primary">→</span> tools/call
          </p>
          <p class="truncate text-muted">
            query: <span class="text-highlighted">"linen"</span>
          </p>
          <p class="text-muted">
            <span class="text-primary">←</span> 3 results
          </p>
        </div>
      </div>
    </div>
  </div>
</template>

<style scoped>
.node {
  border: 1px solid var(--hair);
  border-radius: 12px;
  background: var(--ui-bg);
  box-shadow: 0 1px 2px rgb(0 0 0 / 0.05), 0 16px 32px -20px rgb(0 0 0 / 0.3);
}

:global(.dark) .node {
  background: var(--ui-bg-muted);
  box-shadow: inset 0 1px 0 rgb(255 255 255 / 0.04), 0 20px 40px -24px rgb(0 0 0 / 0.9);
}

.c-k { color: var(--ui-text-dimmed); }
.c-f { color: var(--ui-primary); }
.c-s { color: var(--ui-text-highlighted); }
.c-p { color: var(--ui-text-muted); }

.wire {
  fill: none;
  stroke: var(--ui-border-accented);
}

.flow {
  fill: none;
  stroke: var(--ui-primary);
  stroke-width: 1.5;
  stroke-linecap: round;
  stroke-dasharray: 14 200;
  stroke-dashoffset: 14;
  opacity: 0;
}

.flow.run { animation: flow 0.65s cubic-bezier(0.55, 0, 0.35, 1) forwards; }

@keyframes flow {
  0% { stroke-dashoffset: 14; opacity: 1; }
  100% { stroke-dashoffset: -100; opacity: 1; }
}

.port {
  fill: var(--ui-border-accented);
  transition: fill 0.4s ease;
}

.port.on { fill: var(--ui-primary); }
</style>
