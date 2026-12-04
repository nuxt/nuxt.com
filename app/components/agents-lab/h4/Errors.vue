<script setup lang="ts">
const ic = 'font-mono text-[0.9em] px-1.5 py-0.5 rounded-md bg-elevated border border-default text-highlighted'

type Tone = 'error' | 'muted' | 'dimmed' | 'default' | 'primary'

interface Line { text: string, tone: Tone }

interface Item {
  version: string
  current?: boolean
  title: string
  file: string
  action?: string
  link?: { label: string, to: string }
  lines: Line[]
}

const items: Item[] = [
  {
    version: 'Nuxt 4.5',
    title: 'Stable error codes',
    file: 'Terminal',
    link: { label: 'See NUXT_E1001', to: '/docs/errors/e1001' },
    lines: [
      { text: ' ERROR  [NUXT_E1001]', tone: 'error' },
      { text: 'A composable that needs the Nuxt instance ran outside setup.', tone: 'default' },
      { text: 'why: it was called after an await in a plugin', tone: 'muted' },
      { text: 'fix: call it before the await, or use runWithContext()', tone: 'primary' },
      { text: 'see: nuxt.com/docs/errors/e1001', tone: 'dimmed' }
    ]
  },
  {
    version: 'Nuxt 4.6',
    title: 'Source-mapped server errors',
    file: 'Terminal',
    action: 'Copy as prompt',
    lines: [
      { text: ' ERROR  Cannot read properties of undefined (reading \'title\')', tone: 'error' },
      { text: '  at server/api/posts/[id].get.ts:8:22', tone: 'muted' },
      { text: '   7 |   const post = await getPost(id)', tone: 'dimmed' },
      { text: ' > 8 |   return { title: post.title }', tone: 'default' },
      { text: '     |                      ^', tone: 'error' }
    ]
  },
  {
    version: 'Nuxt 4.7',
    current: true,
    title: 'Validated runtime config',
    file: 'Terminal',
    lines: [
      { text: ' ERROR  Invalid runtime config (2 issues)', tone: 'error' },
      { text: '  ✗ apiSecret         expected string, received undefined', tone: 'default' },
      { text: '  ✗ public.siteUrl    expected URL, received "localhost"', tone: 'default' },
      { text: '', tone: 'dimmed' },
      { text: '  Server stopped. Fix the values above and restart.', tone: 'muted' }
    ]
  }
]

const toneClass: Record<Tone, string> = {
  error: 'text-error',
  muted: 'text-muted',
  dimmed: 'text-dimmed',
  default: 'text-highlighted',
  primary: 'text-primary'
}
</script>

<template>
  <AgentsLabH4Section
    id="errors"
    label="errors"
    title="Errors an agent can fix"
    lede="Three changes, each tied to a release."
    :pair="false"
  >
    <ol class="flex flex-col">
      <li
        v-for="(item, i) in items"
        :key="item.version"
        class="relative grid gap-6 py-10 first:pt-2 lg:grid-cols-2 lg:gap-0 lg:py-12 lg:first:pt-2"
        :class="i > 0 ? 'border-t border-default' : ''"
      >
        <AgentsLabH4Tag
          :label="item.version.replace('Nuxt ', '')"
          :tone="item.current ? 'primary' : 'neutral'"
          :class="i === 0 ? 'top-2' : 'top-12'"
          class="absolute left-1/2 z-10 hidden -translate-x-1/2 lg:inline-flex"
        />

        <div class="flex flex-col lg:pe-12">
          <p class="mb-3 flex h-7 items-center gap-2 font-mono lg:hidden text-[11px] tracking-[0.08em] uppercase">
            <span class="text-dimmed">{{ item.version }}</span>
            <template v-if="item.current">
              <span aria-hidden="true" class="h-3 w-px bg-(--ui-border)" />
              <span class="text-primary">current</span>
            </template>
          </p>
          <h3 class="font-heading text-[24px]/[1.2] font-medium tracking-[-0.02em] text-highlighted">
            {{ item.title }}
          </h3>
          <p class="mt-3 max-w-[44ch] text-[15px]/[1.65] text-muted">
            <template v-if="i === 0">
              Codes like <code :class="ic">NUXT_E1001</code>, with why it happened and a fix.
            </template>
            <template v-else-if="i === 1">
              A code frame, printed in the terminal the agent reads and copyable as an agent prompt.
            </template>
            <template v-else>
              Use a Zod, Valibot or ArkType schema. A bad value stops the server with one error that lists everything wrong.
            </template>
          </p>
          <UButton
            v-if="item.link"
            :to="item.link.to"
            :label="item.link.label"
            variant="link"
            trailing-icon="i-lucide-arrow-right"
            class="mt-2 self-start px-0 min-h-11 text-[15px]"
          />
        </div>

        <div class="min-w-0 lg:ps-12">
          <div class="h4-card flex h-[176px] flex-col overflow-hidden rounded-xl border border-default bg-default">
            <div class="flex h-10 shrink-0 items-center justify-between gap-3 border-b border-default bg-muted/40 ps-4 pe-1.5">
              <span class="flex items-center gap-2 font-mono text-[12px] text-dimmed">
                <UIcon
                  name="i-lucide-square-terminal"
                  class="size-3.5"
                />
                {{ item.file }}
              </span>
              <UButton
                v-if="item.action"
                :label="item.action"
                icon="i-lucide-copy"
                size="xs"
                color="neutral"
                variant="outline"
              />
            </div>
            <pre class="flex-1 overflow-x-auto px-4 py-3 font-mono text-[13px]/[22px]"><code><span
              v-for="(line, j) in item.lines"
              :key="j"
              class="block min-h-[22px] whitespace-pre"
              :class="toneClass[line.tone]"
            >{{ line.text }}</span></code></pre>
          </div>
        </div>
      </li>
    </ol>
  </AgentsLabH4Section>
</template>
