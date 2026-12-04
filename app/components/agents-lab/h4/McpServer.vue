<script setup lang="ts">
const ic = 'font-mono text-[0.9em] px-1.5 py-0.5 rounded-md bg-elevated border border-default text-highlighted'

const tree = [
  { name: 'server/', depth: 0, folder: true },
  { name: 'mcp/', depth: 1, folder: true },
  { name: 'tools/', depth: 2, folder: true },
  { name: 'get-changelog.ts', depth: 3, active: true },
  { name: 'list-modules.ts', depth: 3 },
  { name: 'search-documentation.ts', depth: 3 }
]

const code = `import { z } from 'zod'

export default defineMcpTool({
  description: 'Latest releases of Nuxt and its modules.',
  inputSchema: {
    repo: z.string().optional().describe('e.g. "nuxt/ui"'),
  },
  async handler({ repo }) {
    return $fetch('/api/releases', { query: { repo } })
  },
})`
</script>

<template>
  <AgentsLabH4Section
    id="mcp-server"
    label="mcp-server"
    title="Your own MCP server"
    left-label="Your files"
    right-label="One file, one tool"
  >
    <template #lede>
      Each file in <code :class="ic">server/mcp/</code> is a tool your users' agents can call.
    </template>

    <template #left>
      <div class="flex flex-col gap-8">
        <div class="h4-card rounded-xl border border-default bg-[var(--seam-surface)] p-1.5 font-mono text-[13px]">
          <div
            v-for="row in tree"
            :key="row.name"
            class="flex h-9 items-center gap-2 rounded-[6px] pe-1.5"
            :class="row.active ? 'bg-primary/8 text-highlighted' : 'text-muted'"
            :style="{ paddingInlineStart: `${12 + row.depth * 18}px` }"
          >
            <UIcon
              :name="row.folder ? 'i-lucide-folder' : 'i-lucide-file-code'"
              class="size-4 shrink-0"
              :class="row.active ? 'text-primary' : 'text-dimmed'"
            />
            <span class="min-w-0 truncate">{{ row.name }}</span>
            <span
              v-if="!row.folder"
              class="ms-auto inline-flex h-6 shrink-0 items-center rounded-full border px-2 text-[10px]/none uppercase tracking-[0.08em]"
              :class="row.active ? 'border-primary/40 text-primary' : 'border-default text-dimmed'"
            >tool</span>
          </div>
        </div>

        <div class="flex max-w-[52ch] flex-col gap-4">
          <p class="text-[15px]/[1.65] text-default">
            <code :class="ic">@nuxtjs/mcp-toolkit</code> turns the files in <code :class="ic">server/mcp/</code> into an MCP server. The 13 tools at nuxt.com/mcp are built with it.
          </p>
          <UButton
            to="/modules/mcp"
            label="See the module"
            variant="link"
            trailing-icon="i-lucide-arrow-right"
            class="self-start px-0 min-h-11 text-[15px]"
          />
        </div>
      </div>
    </template>

    <template #right>
      <div class="min-w-0">
        <AgentsLabH4Code
          :code="code"
          lang="ts"
          filename="server/mcp/tools/get-changelog.ts"
          :highlight="[3]"
          line-numbers
          copy
        />
      </div>
    </template>
  </AgentsLabH4Section>
</template>
