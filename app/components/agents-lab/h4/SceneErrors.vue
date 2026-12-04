<script setup lang="ts">
type Tone = 'error' | 'muted' | 'dimmed' | 'default' | 'primary'

// One terminal, three releases: it steps through what each one changed.
const items: { version: string, title: string, lines: [string, Tone][] }[] = [
  {
    version: '4.5',
    title: 'Stable error codes',
    lines: [
      [' ERROR  [NUXT_E1001]', 'error'],
      ['A composable that needs the Nuxt', 'default'],
      ['instance ran outside setup.', 'default'],
      ['why: called after an await in a plugin', 'muted'],
      ['fix: call it before the await,', 'primary'],
      ['     or use runWithContext()', 'primary'],
      ['see: nuxt.com/docs/errors/e1001', 'dimmed']
    ]
  },
  {
    version: '4.6',
    title: 'Source-mapped server errors',
    lines: [
      [' ERROR  Cannot read properties of', 'error'],
      ['        undefined (reading \'title\')', 'error'],
      ['  at server/api/posts/[id].get.ts:8', 'muted'],
      ['', 'dimmed'],
      ['   7 |  const post = await getPost(id)', 'dimmed'],
      [' > 8 |  return { title: post.title }', 'default'],
      ['     |                    ^', 'error']
    ]
  },
  {
    version: '4.7',
    title: 'Validated runtime config',
    lines: [
      [' ERROR  Invalid runtime config', 'error'],
      ['', 'dimmed'],
      ['  ✗ apiSecret', 'default'],
      ['    expected string, received undefined', 'muted'],
      ['  ✗ public.siteUrl', 'default'],
      ['    expected URL, received "localhost"', 'muted'],
      ['  Server stopped. Fix and restart.', 'dimmed']
    ]
  }
]

const tone: Record<Tone, string> = {
  error: 'text-error',
  muted: 'text-muted',
  dimmed: 'text-dimmed',
  default: 'text-highlighted',
  primary: 'text-primary'
}

const root = ref<HTMLElement>()
const visible = useElementVisibility(root, { threshold: 0.4 })
const active = ref(0)
let timer: ReturnType<typeof setInterval> | undefined
function start() {
  clearInterval(timer)
  timer = setInterval(() => {
    active.value = (active.value + 1) % items.length
  }, 3200)
}
watch(visible, (v) => {
  clearInterval(timer)
  if (v && !window.matchMedia('(prefers-reduced-motion: reduce)').matches) start()
})
onBeforeUnmount(() => clearInterval(timer))

function pick(i: number) {
  active.value = i
  if (visible.value) start()
}
</script>

<template>
  <div ref="root" class="absolute inset-0">
    <div class="term absolute top-10 left-0 w-[480px] overflow-hidden rounded-xl border border-(--hair) mask-r-from-75% mask-b-from-55%">
      <div class="flex h-11 items-center gap-1 border-b border-(--hair) ps-3.5 pe-1.5">
        <span class="me-2 flex gap-1.5" aria-hidden="true">
          <span class="size-2.5 rounded-full bg-(--ui-border-accented)" />
          <span class="size-2.5 rounded-full bg-(--ui-border-accented)" />
          <span class="size-2.5 rounded-full bg-(--ui-border-accented)" />
        </span>
        <button
          v-for="(item, i) in items"
          :key="item.version"
          type="button"
          class="inline-flex h-7 items-center gap-1.5 rounded-[7px] px-2.5 font-mono text-[11px]/none transition-colors"
          :class="active === i ? 'bg-elevated text-highlighted' : 'text-dimmed hover:text-muted'"
          :aria-pressed="active === i"
          @click="pick(i)"
        >
          Nuxt {{ item.version }}
        </button>
      </div>
      <div class="grid">
        <pre
          v-for="(item, i) in items"
          :key="item.version"
          class="px-4 py-4 font-mono text-[12.5px]/[22px] transition-opacity duration-500 [grid-area:1/1]"
          :class="active === i ? 'opacity-100' : 'opacity-0'"
          :aria-hidden="active !== i"
        ><span v-for="(l, j) in item.lines" :key="j" class="block min-h-[22px] whitespace-pre" :class="tone[l[1]]">{{ l[0] }}</span></pre>
      </div>
    </div>
  </div>
</template>

<style scoped>
.term {
  background: var(--ui-bg);
  box-shadow: 0 1px 2px rgb(0 0 0 / 0.05), 0 24px 48px -28px rgb(0 0 0 / 0.35);
}

:global(.dark) .term {
  background: var(--ui-bg-muted);
  box-shadow: inset 0 1px 0 rgb(255 255 255 / 0.04), 0 24px 48px -24px rgb(0 0 0 / 0.9);
}
</style>
