<script setup lang="ts">
// The agent's loop, drawn as a diagram on a fixed 1120×480 canvas:
// prompts → files (whose names are the routes) → dev server → back to the agent.
const prompts = [
  'add a products page',
  'load them from an API route',
  'fix what the dev server reports'
]

const files = [
  { name: 'app/pages/products.vue', route: '/products', y: 64 },
  { name: 'server/api/products.get.ts', route: 'GET /api/products', y: 152 }
]

// Connector paths in canvas pixels, measured from the rendered nodes:
// agent 48–332 × 48–218 (prompt rows at y 103 and 147), files 452–824 (y 86 and 174),
// dev server 872–1104 × 72–256. Each wire starts and ends exactly on a node edge.
const paths = [
  { id: 'p0', d: 'M 332 103 C 392 103, 392 86, 452 86', delay: 0 },
  { id: 'p1', d: 'M 332 147 C 392 147, 392 174, 452 174', delay: 0.6 },
  { id: 'f0', d: 'M 824 86 C 848 86, 848 130, 872 130', delay: 1.2 },
  { id: 'f1', d: 'M 824 174 C 848 174, 848 130, 872 130', delay: 1.8 },
  { id: 'back', d: 'M 988 256 L 988 284 Q 988 300 972 300 L 206 300 Q 190 300 190 284 L 190 227', delay: 2.4 }
]

// Where a wire meets a node edge
const ports = [[332, 103], [332, 147], [452, 86], [452, 174], [824, 86], [824, 174], [872, 130], [988, 256]]

const root = ref<HTMLElement>()
const visible = useElementVisibility(root, { threshold: 0.35 })
const step = ref(0)
let timer: ReturnType<typeof setInterval> | undefined

watch(visible, (v) => {
  clearInterval(timer)
  if (!v || import.meta.server || window.matchMedia('(prefers-reduced-motion: reduce)').matches) return
  timer = setInterval(() => {
    step.value = (step.value + 1) % 3
  }, 2400)
})
onBeforeUnmount(() => clearInterval(timer))

const problems = computed(() => step.value === 1 ? 1 : 0)
</script>

<template>
  <div ref="root" class="loop relative lg:absolute lg:inset-0" :class="{ live: visible }">
    <!-- below lg: the same loop as a vertical stack, the return path as a bracket on the right -->
    <div class="relative max-w-[520px] pe-7 lg:hidden">
      <div class="node p-1.5">
        <div class="flex h-7 items-center gap-2 px-2.5 font-mono text-[10px]/none tracking-[0.08em] text-dimmed uppercase">
          <UIcon name="i-lucide-bot" class="size-3.5" />
          Your agent
        </div>
        <ul class="flex flex-col gap-1">
          <li
            v-for="(p, i) in prompts"
            :key="p"
            class="row flex h-10 items-center gap-2.5 rounded-[7px] px-2.5 font-mono text-[12px]"
            :class="step === i ? 'on text-highlighted' : 'text-muted'"
          >
            <span :class="step === i ? 'text-primary' : 'text-dimmed'">›</span>
            <span class="truncate">{{ p }}</span>
          </li>
        </ul>
      </div>

      <div class="link" aria-hidden="true" />

      <div class="flex flex-col gap-2">
        <div
          v-for="(f, i) in files"
          :key="f.name"
          class="node flex h-11 items-center gap-2.5 ps-3 pe-1.5 font-mono text-[12px]"
          :class="step === i || (step === 2 && i === 1) ? 'text-highlighted' : 'text-muted'"
        >
          <UIcon name="i-lucide-file-code" class="size-3.5 shrink-0 text-dimmed" />
          <span class="min-w-0 truncate">{{ f.name }}</span>
          <span
            class="ms-auto inline-flex h-7 shrink-0 items-center rounded-[6px] px-2 text-[11px] transition-colors duration-500"
            :class="step === i ? 'bg-primary/10 text-primary' : 'bg-muted text-dimmed'"
          >{{ f.route.replace('GET ', '') }}</span>
        </div>
      </div>

      <div class="link" aria-hidden="true" />

      <div class="node overflow-hidden">
        <div class="flex h-9 items-center gap-2 border-b border-(--hair) px-3.5 font-mono text-[10px]/none tracking-[0.08em] text-dimmed uppercase">
          <span class="relative flex size-1.5">
            <span class="ping absolute inline-flex size-full rounded-full bg-primary opacity-60" />
            <span class="relative inline-flex size-1.5 rounded-full bg-primary" />
          </span>
          Dev server
          <span class="ms-auto tracking-normal normal-case">typecheck 0.6 s</span>
        </div>
        <div class="h-10 px-3.5 font-mono text-[11px]/10 transition-colors duration-500" :class="problems ? 'text-error' : 'text-dimmed'">
          {{ problems ? 'TS2322 · products.get.ts:12' : 'no problems' }}
        </div>
      </div>

      <!-- the agent reads the report: from the server's middle back into the agent's middle -->
      <div class="bracket absolute top-[85px] right-0 bottom-[39px] w-7" aria-hidden="true">
        <svg width="7" height="8" viewBox="0 0 7 8" class="absolute -top-1 -left-px">
          <path d="M 0 4 L 7 0.5 L 7 7.5 Z" class="head" />
        </svg>
      </div>
    </div>

    <div class="canvas absolute top-0 -left-12 h-[480px] w-[1120px] origin-top-left mask-r-from-97% mask-b-from-70% max-lg:hidden">
      <svg width="1120" height="480" class="absolute inset-0" aria-hidden="true">
        <path v-for="p in paths" :key="p.id" :d="p.d" class="wire" :class="{ dashed: p.id === 'back' }" />
        <!-- a short highlight runs along each wire, on the exact same path -->
        <path
          v-for="p in paths"
          :key="`flow-${p.id}`"
          :d="p.d"
          pathLength="100"
          class="flow"
          :style="{ animationDelay: `${p.delay}s` }"
        />
        <!-- arrowhead: its tip touches the agent panel, its base meets the line -->
        <path d="M 185.5 227 L 190 219.5 L 194.5 227 Z" class="head" />
      </svg>

      <!-- prompts -->
      <div class="node absolute top-12 left-12 w-[284px] p-1.5">
        <div class="flex h-7 items-center gap-2 px-2.5 font-mono text-[10px]/none tracking-[0.08em] text-dimmed uppercase">
          <UIcon name="i-lucide-bot" class="size-3.5" />
          Your agent
        </div>
        <ul class="flex flex-col gap-1">
          <li
            v-for="(p, i) in prompts"
            :key="p"
            class="row flex h-10 items-center gap-2.5 rounded-[7px] px-2.5 font-mono text-[12px]"
            :class="step === i ? 'on text-highlighted' : 'text-muted'"
          >
            <span :class="step === i ? 'text-primary' : 'text-dimmed'">›</span>
            <span class="truncate">{{ p }}</span>
          </li>
        </ul>
      </div>

      <!-- files: the name is the route -->
      <div
        v-for="(f, i) in files"
        :key="f.name"
        class="node absolute left-[452px] flex h-11 w-[372px] items-center gap-2.5 ps-3 pe-1.5 font-mono text-[12px]"
        :style="{ top: `${f.y}px` }"
        :class="step === i || (step === 2 && i === 1) ? 'text-highlighted' : 'text-muted'"
      >
        <UIcon name="i-lucide-file-code" class="size-3.5 shrink-0 text-dimmed" />
        <span class="truncate">{{ f.name }}</span>
        <span
          class="ms-auto inline-flex h-7 shrink-0 items-center rounded-[6px] px-2 text-[11px] transition-colors duration-500"
          :class="step === i ? 'bg-primary/10 text-primary' : 'bg-muted text-dimmed'"
        >{{ f.route }}</span>
      </div>

      <span class="absolute top-[222px] left-[456px] font-mono text-[10px] tracking-[0.06em] text-dimmed uppercase">The file name is the route</span>

      <!-- dev server -->
      <div class="node absolute top-[72px] left-[872px] w-[232px] overflow-hidden">
        <div class="flex h-9 items-center gap-2 border-b border-(--hair) px-3.5 font-mono text-[10px]/none tracking-[0.08em] text-dimmed uppercase">
          <span class="relative flex size-1.5">
            <span class="ping absolute inline-flex size-full rounded-full bg-primary opacity-60" />
            <span class="relative inline-flex size-1.5 rounded-full bg-primary" />
          </span>
          Dev server
        </div>
        <dl class="grid grid-cols-[1fr_auto] gap-y-2.5 px-3.5 py-3.5 font-mono text-[12px]/none">
          <dt class="text-dimmed">
            typecheck
          </dt>
          <dd class="text-highlighted tabular-nums">
            0.6 s
          </dd>
          <dt class="text-dimmed">
            problems
          </dt>
          <dd class="tabular-nums transition-colors duration-500" :class="problems ? 'text-error' : 'text-primary'">
            {{ problems }}
          </dd>
          <dt class="text-dimmed">
            routes
          </dt>
          <dd class="text-highlighted tabular-nums">
            2
          </dd>
          <dt class="text-dimmed">
            ready
          </dt>
          <dd class="text-highlighted">
            :3000
          </dd>
        </dl>
        <div class="h-10 border-t border-(--hair) px-3.5 font-mono text-[11px]/10 transition-colors duration-500" :class="problems ? 'text-error' : 'text-dimmed'">
          {{ problems ? 'TS2322 · products.get.ts:12' : 'no problems' }}
        </div>
      </div>

      <svg width="1120" height="480" class="pointer-events-none absolute inset-0" aria-hidden="true">
        <circle
          v-for="([x, y], i) in ports"
          :key="i"
          :cx="x"
          :cy="y"
          r="2.5"
          class="port"
        />
      </svg>

      <span class="label absolute top-[290px] left-[589px] -translate-x-1/2 px-3 font-mono text-[10px]/5 tracking-[0.06em] text-dimmed uppercase">The agent reads the report</span>
    </div>
  </div>
</template>

<style scoped>
.node {
  border: 1px solid var(--hair);
  border-radius: 12px;
  background: var(--ui-bg);
  box-shadow: 0 1px 2px rgb(0 0 0 / 0.05), 0 12px 28px -18px rgb(0 0 0 / 0.3);
  transition: color 0.5s ease;
}

:global(.dark) .node {
  background: var(--ui-bg-muted);
  box-shadow: inset 0 1px 0 rgb(255 255 255 / 0.04), 0 20px 40px -24px rgb(0 0 0 / 0.9);
}

.row { transition: background-color 0.4s ease, color 0.4s ease; }
.row.on { background: var(--ui-bg-elevated); }

.label { background: var(--ui-bg); }

.wire {
  fill: none;
  stroke: var(--ui-border-accented);
  stroke-width: 1;
}

.wire.dashed { stroke-dasharray: 3 4; }

/* vertical connector between stacked nodes, with a port at each end */
.link {
  position: relative;
  height: 20px;
  margin-left: 22px;
  width: 1px;
  background: var(--ui-border-accented);
}

.link::before, .link::after {
  content: "";
  position: absolute;
  left: -2px;
  width: 5px;
  height: 5px;
  border-radius: 999px;
  background: var(--ui-border-accented);
}

.link::before { top: -2.5px; }
.link::after { bottom: -2.5px; }

.bracket {
  border: 1px dashed var(--ui-border-accented);
  border-left: 0;
  border-radius: 0 10px 10px 0;
}

.head { fill: var(--ui-border-accented); }

.port { fill: var(--ui-border-accented); }

.flow {
  fill: none;
  stroke: var(--ui-primary);
  stroke-width: 1.5;
  stroke-linecap: round;
  stroke-dasharray: 10 300;
  stroke-dashoffset: 10;
  opacity: 0;
  animation: flow 3s cubic-bezier(0.55, 0, 0.35, 1) infinite paused;
}

.live .flow { animation-play-state: running; }

@keyframes flow {
  0% { stroke-dashoffset: 10; opacity: 1; }
  70%, 100% { stroke-dashoffset: -100; opacity: 1; }
}

.ping { animation: ping 2s cubic-bezier(0, 0, 0.2, 1) infinite; }

@keyframes ping {
  75%, 100% { transform: scale(2.4); opacity: 0; }
}

@media (prefers-reduced-motion: reduce) {
  .flow, .ping { animation: none; opacity: 0; }
}
</style>
