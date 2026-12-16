<script setup lang="ts">
type Tone = 'error' | 'muted' | 'dimmed' | 'default' | 'primary'

// One terminal, three releases.
const items: { label: string, icon: string, detail: string, lines: [string, Tone][] }[] = [
  {
    label: 'Error codes',
    icon: 'i-lucide-hash',
    detail: 'Nuxt 4.5',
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
    label: 'Stack trace',
    icon: 'i-lucide-list-tree',
    detail: 'Nuxt 4.6',
    lines: [
      [' ERROR  Cannot read properties of', 'error'],
      ['        undefined (reading \'price\')', 'error'],
      ['  at server/api/products/[id].get.ts:8', 'muted'],
      ['', 'dimmed'],
      ['   7 |  const p = await getProduct(id)', 'dimmed'],
      [' > 8 |  return { price: p.price }', 'default'],
      ['     |                    ^', 'error']
    ]
  },
  {
    label: 'Config',
    icon: 'i-lucide-settings-2',
    detail: 'Nuxt 4.7',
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
  error: 'text-red-700 dark:text-error',
  muted: 'text-muted',
  dimmed: 'text-dimmed',
  default: 'text-highlighted',
  primary: 'text-green-700 dark:text-primary'
}

const active = ref(1)
</script>

<template>
  <LandingAgentsSceneTabs
    v-slot="{ index }"
    v-model="active"
    :items="items"
    role="group"
    aria-label="Error examples"
    class="overflow-hidden rounded-xl border border-(--hair)"
  >
    <pre class="overflow-x-auto px-3 py-4 font-mono text-[clamp(11px,3.3vw,13px)]/[22px] sm:p-5 sm:leading-6"><span v-for="(line, i) in items[index]!.lines" :key="i" class="block min-h-lh whitespace-pre" :class="tone[line[1]]">{{ line[0] }}</span></pre>
  </LandingAgentsSceneTabs>
</template>
