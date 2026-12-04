<script setup lang="ts">
const ic = 'font-mono text-[0.9em] px-1.5 py-0.5 rounded-md bg-elevated border border-default text-highlighted'

const tabs = [
  { label: 'Claude Code', slot: 'claude' as const },
  { label: 'Cursor', slot: 'cursor' as const },
  { label: 'VS Code', slot: 'vscode' as const }
]

const claude = 'claude mcp add --transport http nuxt https://nuxt.com/mcp'

const cursorJson = `{
  "mcpServers": {
    "nuxt": {
      "type": "http",
      "url": "https://nuxt.com/mcp"
    }
  }
}`

const vscodeJson = `{
  "servers": {
    "nuxt": {
      "type": "http",
      "url": "https://nuxt.com/mcp"
    }
  }
}`

const cursorLink = 'cursor://anysphere.cursor-deeplink/mcp/install?name=nuxt&config=eyJ0eXBlIjoiaHR0cCIsInVybCI6Imh0dHBzOi8vbnV4dC5jb20vbWNwIn0%3D'

// Keep in sync with the tools served at nuxt.com/mcp
const tools = [
  'get-documentation-page',
  'get-getting-started-guide',
  'get-blog-post',
  'get-deploy-provider',
  'get-module',
  'get-changelog',
  'get-nuxter',
  'list-documentation-pages',
  'list-blog-posts',
  'list-deploy-providers',
  'list-modules',
  'list-nuxters',
  'search-documentation'
]

const verbIcon = (t: string) => t.startsWith('get-') ? 'i-lucide-file-text' : t.startsWith('list-') ? 'i-lucide-list' : 'i-lucide-search'

// One tool at a time lights up, as if an agent were calling it.
const calling = ref(-1)
const list = ref<HTMLElement>()
let timer: ReturnType<typeof setInterval> | undefined
let io: IntersectionObserver | undefined
const order = [12, 0, 10, 5, 7, 4, 1, 9]
onMounted(() => {
  if (!list.value || window.matchMedia('(prefers-reduced-motion: reduce)').matches) return
  io = new IntersectionObserver(([e]) => {
    clearInterval(timer)
    if (!e?.isIntersecting) return
    let i = 0
    calling.value = order[0]!
    timer = setInterval(() => {
      i = (i + 1) % order.length
      calling.value = order[i]!
    }, 1400)
  }, { threshold: 0.5 })
  io.observe(list.value)
})
onBeforeUnmount(() => {
  io?.disconnect()
  clearInterval(timer)
})

const docs = ['/llms.txt', '/llms-full.txt', '/sitemap.md']
</script>

<template>
  <AgentsLabH4Section
    id="connect-your-agent"
    label="setup"
    title="Connect your agent"
    lede="The MCP server has 13 tools for docs, modules, deploy guides and release notes."
    left-label="You add"
    right-label="The agent gets"
  >
    <template #left>
      <div class="flex min-w-0 flex-col gap-8">
        <div class="flex flex-col gap-2">
          <span class="text-[13px] font-medium text-muted">MCP server URL</span>
          <UInputCopy
            value="https://nuxt.com/mcp"
            label="https://nuxt.com/mcp"
            size="xl"
          />
        </div>

        <UTabs
          :items="tabs"
          variant="pill"
          color="neutral"
          class="w-full"
          :ui="{ root: 'items-stretch', list: 'w-full sm:w-fit sm:self-start', content: 'w-full pt-4' }"
        >
          <template #claude>
            <div>
              <AgentsLabH4Code
                :code="claude"
                lang="bash"
                filename="Terminal"
                copy
              />
            </div>
          </template>
          <template #cursor>
            <div class="flex flex-col gap-4">
              <UButton
                :to="cursorLink"
                external
                label="Install in Cursor"
                color="neutral"
                icon="i-lucide-mouse-pointer-2"
                size="lg"
                class="self-start"
              />
              <p class="text-[14px]/[1.5] text-muted">
                Or add it to your project yourself:
              </p>
              <AgentsLabH4Code
                :code="cursorJson"
                lang="json"
                filename=".cursor/mcp.json"
                line-numbers
                copy
              />
            </div>
          </template>
          <template #vscode>
            <div>
              <AgentsLabH4Code
                :code="vscodeJson"
                lang="json"
                filename=".vscode/mcp.json"
                line-numbers
                copy
              />
            </div>
          </template>
        </UTabs>

        <ul class="flex flex-col gap-3 text-[14px]/[1.6] text-muted">
          <li class="flex gap-3">
            <UIcon
              name="i-lucide-book-open"
              class="mt-[3px] size-4 shrink-0 text-dimmed"
            />
            <span>
              Another client?
              <NuxtLink
                to="/docs/guide/ai/mcp"
                class="font-medium text-highlighted transition-colors hover:text-primary"
              >See the MCP docs</NuxtLink>
              for setup in other agents and editors.
            </span>
          </li>
          <li class="flex gap-3">
            <UIcon
              name="i-lucide-info"
              class="mt-[3px] size-4 shrink-0 text-dimmed"
            />
            <span>Tip: send an <code :class="ic">X-MCP-Tools</code> header that names only the tools you need.</span>
          </li>
          <li class="flex gap-3">
            <UIcon
              name="i-lucide-plug"
              class="mt-[3px] size-4 shrink-0 text-dimmed"
            />
            <span>Using Nuxt UI? Add its server at <code :class="ic">https://ui.nuxt.com/mcp</code> or its skill with <code :class="ic">npx skills add nuxt/ui</code>.</span>
          </li>
        </ul>
      </div>
    </template>

    <template #right>
      <div class="flex min-w-0 flex-col gap-4">
        <div ref="list" class="h4-card overflow-hidden rounded-xl border border-default bg-default">
          <div class="flex h-11 items-center justify-between gap-3 border-b border-default ps-4 pe-2 font-mono text-[12px]/none">
            <span class="flex min-w-0 items-center gap-2 text-dimmed">
              <span class="text-muted">tools/list</span>
              <span aria-hidden="true" class="h-3 w-px bg-(--ui-border)" />
              <span class="truncate">nuxt.com/mcp</span>
            </span>
            <span class="inline-flex h-7 shrink-0 items-center gap-2 rounded-full bg-primary/10 px-3 text-primary">
              <span class="relative flex size-1.5">
                <span class="absolute inline-flex size-full animate-ping rounded-full bg-primary opacity-60 motion-reduce:hidden" />
                <span class="relative inline-flex size-1.5 rounded-full bg-primary" />
              </span>
              {{ tools.length }} tools
            </span>
          </div>
          <ul class="grid gap-px bg-(--ui-border) sm:grid-cols-2">
            <li
              v-for="(t, i) in tools"
              :key="t"
              class="flex h-11 min-w-0 items-center gap-3 bg-default px-4 font-mono text-[12.5px] transition-colors duration-300"
              :class="calling === i ? 'text-highlighted' : 'text-muted'"
            >
              <span
                class="grid size-6 shrink-0 place-items-center rounded-[7px] border transition-colors duration-300"
                :class="calling === i ? 'border-primary/40 bg-primary/10 text-primary' : 'border-default bg-muted/50 text-dimmed'"
              >
                <UIcon :name="verbIcon(t)" class="size-3" />
              </span>
              <span class="truncate">{{ t }}</span>
              <span
                class="ms-auto shrink-0 text-[10px] tracking-[0.06em] text-primary uppercase transition-opacity duration-300"
                :class="calling === i ? 'opacity-100' : 'opacity-0'"
                aria-hidden="true"
              >call</span>
            </li>
            <li aria-hidden="true" class="hidden bg-default sm:block" />
          </ul>
        </div>

        <div class="h4-card rounded-xl border border-default bg-default p-5">
          <div class="flex items-center gap-2">
            <UIcon
              name="i-lucide-file-text"
              class="size-4 text-dimmed"
            />
            <h3 class="text-[15px] font-medium text-highlighted">
              Markdown docs
            </h3>
          </div>
          <p class="mt-2 text-[14px]/[1.6] text-muted">
            Add <code :class="ic">.md</code> to a docs URL or send <code :class="ic">Accept: text/markdown</code>.
          </p>
          <ul class="mt-4 flex flex-wrap gap-2">
            <li
              v-for="d in docs"
              :key="d"
            >
              <a
                :href="d"
                class="inline-flex h-8 items-center gap-1.5 rounded-md border border-default bg-muted/40 px-2.5 font-mono text-[12px] text-highlighted transition-colors hover:border-accented hover:text-primary"
              >
                {{ d }}
                <UIcon
                  name="i-lucide-arrow-up-right"
                  class="size-3.5 text-dimmed"
                />
              </a>
            </li>
          </ul>
        </div>
      </div>
    </template>
  </AgentsLabH4Section>
</template>
