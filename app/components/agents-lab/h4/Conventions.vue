<script setup lang="ts">
const ic = 'font-mono text-[0.9em] px-1.5 py-0.5 rounded-md bg-elevated border border-default text-highlighted'

interface Row {
  depth: number
  name: string
  folder?: boolean
  highlight?: boolean
  read: string
}

const rows: Row[] = [
  { depth: 0, name: 'app/', folder: true, read: 'the Vue app' },
  { depth: 1, name: 'components/', folder: true, read: 'auto-imported components' },
  { depth: 1, name: 'pages/', folder: true, read: 'one file, one route' },
  { depth: 2, name: 'index.vue', read: 'the route /' },
  { depth: 0, name: 'server/', folder: true, read: 'runs on the server' },
  { depth: 1, name: 'api/', folder: true, read: 'HTTP routes under /api' },
  { depth: 2, name: 'posts.get.ts', highlight: true, read: 'GET /api/posts' },
  { depth: 0, name: 'nuxt.config.ts', read: 'one config for the app' }
]

const command = `curl -s https://nuxt.com/agent-results.json \\
  | jq -r '.metadata.experiments as $e
  | [$e[] | select(.tier == 1) | .name] as $m
  | [.results[$m[]][] | .result.firstRunSuccess]
  | "\\(map(select(.)) | length)/\\(length) first-try"'`
</script>

<template>
  <AgentsLabH4Section
    id="conventions"
    label="conventions"
    title="Conventions are the map"
  >
    <template #lede>
      A path like <code :class="ic">server/api/posts.get.ts</code> already says what the file is, so the agent has less to decide.
    </template>

    <template #left>
      <div class="h4-card overflow-hidden rounded-xl border border-default bg-default">
        <div class="flex h-10 items-center gap-2 border-b border-default bg-muted/40 px-4 font-mono text-[12px] text-dimmed">
          <UIcon
            name="i-lucide-folder-tree"
            class="size-3.5"
          />
          my-app
        </div>
        <ul class="py-3 font-mono text-[13px]">
          <li
            v-for="row in rows"
            :key="row.name"
            class="flex h-7 items-center gap-2 pe-4"
            :class="row.highlight ? 'bg-primary/8 text-highlighted' : 'text-toned'"
            :style="{ paddingInlineStart: `${16 + row.depth * 20}px` }"
          >
            <UIcon
              :name="row.folder ? 'i-lucide-folder' : 'i-lucide-file-code'"
              class="size-3.5 shrink-0"
              :class="row.highlight ? 'text-primary' : 'text-dimmed'"
            />
            <span class="truncate">{{ row.name }}</span>
          </li>
        </ul>
      </div>
    </template>

    <template #right>
      <div class="h4-card overflow-hidden rounded-xl border border-default bg-default">
        <div class="flex h-10 items-center gap-2 border-b border-default bg-muted/40 px-4 font-mono text-[12px] text-dimmed">
          <UIcon
            name="i-lucide-scan-text"
            class="size-3.5"
          />
          what each name says
        </div>
        <ul class="py-3 text-[13px]">
          <li
            v-for="row in rows"
            :key="row.name"
            class="grid h-7 grid-cols-[minmax(0,8.5rem)_minmax(0,1fr)] sm:grid-cols-[minmax(0,10rem)_minmax(0,1fr)] items-center gap-3 px-4"
            :class="row.highlight ? 'bg-primary/8' : ''"
          >
            <span
              v-if="row.highlight"
              class="truncate font-mono"
            >
              <span class="text-highlighted">posts</span><span class="text-primary">.get</span><span class="text-muted">.ts</span>
            </span>
            <span
              v-else
              class="truncate font-mono text-highlighted"
            >{{ row.name }}</span>
            <span
              class="truncate"
              :class="row.highlight ? 'text-highlighted' : 'text-muted'"
            >{{ row.read }}</span>
          </li>
        </ul>
      </div>
    </template>

    <template #below>
      <div class="grid gap-10 lg:grid-cols-2 lg:gap-x-24 items-start">
        <div class="flex flex-col">
          <p class="flex items-baseline font-heading font-medium leading-none tracking-[-0.04em] text-highlighted">
            <span class="text-[88px] sm:text-[120px]">91</span>
            <span class="ms-1 text-[36px] sm:text-[48px] text-muted">%</span>
          </p>
          <p class="mt-5 text-[17px]/[1.5] font-medium text-highlighted">
            Agent runs right on the first try
          </p>
          <p class="mt-2 max-w-[46ch] text-[15px]/[1.65] text-muted">
            320 of 352 runs: 11 models, 32 Nuxt tasks, each in a fresh sandbox with hidden checks.
          </p>
          <UButton
            to="/evals"
            label="See the evals"
            variant="link"
            trailing-icon="i-lucide-arrow-right"
            class="mt-3 self-start px-0 min-h-11 text-[15px]"
          />
        </div>

        <div class="flex min-w-0 flex-col gap-2">
          <AgentsLabH4Code
            :code="command"
            lang="bash"
            filename="Terminal"
            copy
          />
          <div class="flex h-10 items-center gap-3 rounded-lg border border-default bg-default px-4 font-mono text-[13px]">
            <span class="text-dimmed">output</span>
            <span class="h-4 w-px bg-(--ui-border)" />
            <span class="text-primary">320/352 first-try</span>
          </div>
        </div>
      </div>
    </template>
  </AgentsLabH4Section>
</template>
