<script setup lang="ts">
const docs = 'https://mcp-toolkit.nuxt.dev/1.x/'
const server = { type: 'http', url: 'https://nuxt.com/mcp' }
const migration = 'Move pages/ into app/pages/.'
const upgrade = 'List the steps to upgrade this app to Nuxt 4.'
const examples = [
  {
    id: 'tools',
    label: 'Let agents call your API',
    detail: 'Four lines of code turn your releases API into a tool agents can call.',
    path: 'core/tools/define-tools',
    filename: 'server/mcp/tools/list-releases.ts',
    code: `export default defineMcpTool({
  description: 'List recent releases',
  handler: () => $fetch('/api/releases')
})`
  },
  {
    id: 'resources',
    label: 'Share your docs',
    detail: 'Publish a migration guide as a resource that agents can read directly.',
    path: 'core/resources/define-resources',
    filename: 'server/mcp/resources/migration.ts',
    code: `export default defineMcpResource({
  uri: 'docs://migration',
  mimeType: 'text/markdown',
  handler: () => '${migration}'
})`
  },
  {
    id: 'prompts',
    label: 'Reuse a prompt',
    detail: 'Save a common request as a slash command in supported editors.',
    path: 'core/prompts/define-prompts',
    filename: 'server/mcp/prompts/upgrade.ts',
    code: `export default defineMcpPrompt({
  description: 'Plan a Nuxt 4 upgrade',
  handler: () =>
    '${upgrade}'
})`
  },
  {
    id: 'oauth',
    label: 'Use your existing sign-in',
    detail: 'Built-in OAuth adapters verify access tokens from your auth provider.',
    path: 'authentication/providers',
    filename: 'server/mcp/index.ts',
    code: `import { betterAuth } from '@nuxtjs/mcp-toolkit/oauth/better-auth'

export default defineMcpServer({
  oauth: betterAuth()
})`
  },
  {
    id: 'install',
    label: 'Connect an editor',
    detail: 'Enable mcp.install to use the built-in buttons for Cursor and VS Code.',
    path: 'getting-started/connection#install-buttons',
    filename: 'app/components/McpInstall.vue',
    code: `<template>
  <InstallButton url="${server.url}" />
  <InstallButton url="${server.url}" ide="vscode" />
</template>`
  },
  {
    id: 'feedback',
    label: 'Collect agent feedback',
    detail: 'Agents can report missing docs or tools. Each report goes to your server logs.',
    path: 'observability/feedback',
    filename: 'nuxt.config.ts',
    code: `export default defineNuxtConfig({
  modules: ['@nuxtjs/mcp-toolkit'],
  mcp: { feedback: true }
})`
  }
]

const releases = [
  { repo: 'nuxt/ui', tag: 'v4.13.2' },
  { repo: 'nuxt/devtools', tag: 'v4.3.0' },
  { repo: 'nuxt/nuxt', tag: 'v4.7.1' }
]

const providers = [
  { name: 'Better Auth', icon: 'i-simple-icons-betterauth' },
  { name: 'Clerk', icon: 'i-simple-icons-clerk' },
  { name: 'Okta', icon: 'i-simple-icons-okta' },
  { name: 'WorkOS', icon: 'i-logos-workos-icon' }
]

// Use the public HTTPS origin directly. The deployed deeplink route can infer HTTP behind a proxy.
const cursor = `cursor://anysphere.cursor-deeplink/mcp/install?name=Nuxt&config=${encodeURIComponent(btoa(JSON.stringify(server)))}`
const vscode = `vscode:mcp/install?${encodeURIComponent(JSON.stringify({ name: 'Nuxt', ...server }))}`

const features = [
  { label: 'Schema validation', icon: 'i-lucide-braces', path: 'core/tools/input-schemas' },
  { label: 'DevTools Inspector', icon: 'i-lucide-scan-eye', path: 'getting-started/inspector' },
  { label: 'Live progress', icon: 'i-lucide-loader', path: 'core/tools/progress-cancellation' },
  { label: 'Testing helpers', icon: 'i-lucide-flask-conical', path: 'advanced/tooling/testing' },
  { label: 'Tracing and logs', icon: 'i-lucide-activity', path: 'observability/overview' }
]

const views = [{ label: 'Preview' }, { label: 'Code' }]
const view = ref(0)
const expanded = ref(examples.map((_, i) => i === 0))
</script>

<template>
  <section id="mcp-server" aria-labelledby="toolkit-title" class="@container scroll-mt-28">
    <div class="grid grid-cols-1 @min-[1000px]:grid-cols-[1fr_auto] @min-[1000px]:gap-x-8">
      <header class="pb-2 @min-[1000px]:pb-6">
        <h3 id="toolkit-title" class="flex items-center gap-2.5 font-heading text-[min(7.5vw,36px)]/tight font-medium tracking-[-0.035em] text-highlighted">
          <UIcon name="i-simple-icons-modelcontextprotocol" class="size-[0.9em] text-green-700 dark:text-primary" />
          Nuxt MCP Toolkit
          <span class="rounded-md bg-primary/8 px-1.5 py-1 font-mono text-[11px]/none tracking-normal text-green-700 ring ring-primary/25 dark:text-primary">v1</span>
        </h3>
        <p class="mt-2 text-[15px]/6 text-pretty text-muted sm:text-base/7">
          Give agents access to your API and docs with the <NuxtLink to="/modules/mcp" class="text-default underline decoration-accented underline-offset-4 hover:text-primary">module behind nuxt.com/mcp</NuxtLink>.
        </p>
      </header>

      <div class="z-10 flex items-center justify-between gap-5 bg-default py-3 @max-[1000px]:sticky @max-[1000px]:top-(--ui-header-height) @min-[1000px]:pt-0 @min-[1000px]:pb-6">
        <LandingAgentsSceneSwitch v-model="view" label="MCP Toolkit examples" :items="views" />
        <NuxtLink :to="docs + 'getting-started/installation'" class="inline-flex min-h-11 items-center gap-1.5 text-sm font-medium text-highlighted hover:text-green-700 @min-[650px]:min-h-10 dark:hover:text-primary">
          Get started <UIcon name="i-lucide-arrow-up-right" class="size-4" />
        </NuxtLink>
      </div>

      <div class="col-span-full grid grid-cols-1 gap-px bg-(--hair) py-px @min-[650px]:grid-cols-2 @min-[1000px]:grid-cols-3">
        <article v-for="(item, i) in examples" :key="item.id" :aria-labelledby="`toolkit-${item.id}`" class="flex min-w-0 flex-col bg-default @min-[650px]:px-5 @min-[650px]:pt-5 @min-[650px]:pb-2 @min-[1160px]:px-7">
          <h4 :id="`toolkit-${item.id}`" class="font-heading text-lg/6 font-medium tracking-tight text-highlighted">
            <button
              type="button"
              :aria-expanded="expanded[i]"
              :aria-controls="`example-${item.id}`"
              class="group flex min-h-14 w-full items-center justify-between gap-2 text-start text-base focus-visible:outline-primary @min-[650px]:hidden"
              @click="expanded[i] = !expanded[i]"
            >
              {{ item.label }}
              <UIcon name="i-lucide-chevron-down" class="size-4 text-muted group-aria-expanded:rotate-180 motion-safe:transition-transform" />
            </button>
            <NuxtLink :to="docs + item.path" class="group hidden items-center gap-1.5 rounded-sm hover:text-green-700 focus-visible:outline-primary @min-[650px]:inline-flex dark:hover:text-primary">
              {{ item.label }}
              <UIcon name="i-lucide-arrow-up-right" class="size-3.5 text-dimmed group-hover:text-current" />
            </NuxtLink>
          </h4>
          <div :id="`example-${item.id}`" class="grow flex-col @min-[650px]:flex" :class="expanded[i] ? 'flex' : 'hidden'">
            <p class="mb-1.5 text-sm/5 text-balance text-muted @min-[650px]:mt-1.5">
              {{ item.detail }}
            </p>

            <div class="@container mt-auto grid @min-[650px]:min-h-40">
              <LandingAgentsCode
                v-if="view === 1"
                :code="item.code"
                :lang="item.id === 'install' ? 'vue' : 'ts'"
                :filename="item.filename"
                class="editor self-start border-0"
              />
              <div v-else class="w-full max-w-72 py-3 text-[13px]/5 text-highlighted md:pt-6 md:pb-0">
                <div v-if="item.id === 'tools'" class="font-mono text-xs">
                  <div class="mb-2 flex items-center gap-2">
                    <UIcon name="i-lucide-wrench" class="size-4 text-muted" />
                    list-releases
                    <UIcon name="i-lucide-check" class="size-3.5 text-green-700 dark:text-primary" />
                  </div>
                  <div class="ms-2 grid gap-2 border-s border-default py-1 ps-4">
                    <div v-for="release in releases" :key="release.repo" class="flex items-center gap-2">
                      <UIcon name="i-lucide-tag" class="size-3.5 text-dimmed" />
                      {{ release.repo }}
                      <span class="ms-auto text-muted">{{ release.tag }}</span>
                    </div>
                  </div>
                </div>

                <div v-else-if="item.id === 'resources'" class="paper rounded-xl border border-default bg-default p-4">
                  <div class="mb-3 flex items-center gap-2 border-b border-dashed border-default pb-3 font-mono text-xs text-muted">
                    <UIcon name="i-lucide-file-text" class="size-4 text-green-700 dark:text-primary" />
                    docs://migration
                  </div>
                  {{ migration }}
                </div>

                <div v-else-if="item.id === 'prompts'" class="paper overflow-hidden rounded-xl border border-default bg-default">
                  <div class="flex items-center justify-between border-b border-default bg-muted px-3 py-2">
                    <code class="font-medium text-green-700 dark:text-primary">/upgrade</code>
                    <UIcon name="i-lucide-corner-down-left" class="size-3.5 text-muted" />
                  </div>
                  <div class="px-3 py-2.5 text-balance">
                    {{ upgrade }}
                  </div>
                </div>

                <div v-else-if="item.id === 'oauth'" class="flex justify-between text-[11px] text-muted">
                  <div v-for="provider in providers" :key="provider.name" class="grid justify-items-center gap-2">
                    <span class="paper grid size-15 place-items-center rounded-2xl border border-default bg-default text-highlighted">
                      <UIcon :name="provider.icon" class="size-6" />
                    </span>
                    {{ provider.name }}
                  </div>
                </div>

                <div v-else-if="item.id === 'install'" class="grid gap-2.5">
                  <InstallButton :url="server.url" :href="cursor" class="min-h-11 justify-center rounded-lg md:min-h-10" />
                  <InstallButton :url="server.url" :href="vscode" ide="vscode" class="min-h-11 justify-center rounded-lg md:min-h-10" />
                </div>

                <div v-else>
                  <div class="mb-2 flex items-center gap-2 font-mono text-xs text-muted">
                    <UIcon name="i-custom-nuxt" class="size-4 text-green-700 dark:text-primary" />
                    send-feedback
                    <UIcon name="i-lucide-check" class="size-3.5 text-green-700 dark:text-primary" />
                  </div>
                  <p class="rounded-2xl rounded-tl-sm bg-muted px-4 py-3 text-pretty">
                    Could you add a migration example for Nuxt layers?
                  </p>
                </div>
              </div>
            </div>
            <NuxtLink :to="docs + item.path" class="mb-2 inline-flex min-h-11 items-center gap-1.5 self-start text-sm font-medium text-highlighted focus-visible:outline-primary @min-[650px]:hidden">
              Read the docs<span class="sr-only">: {{ item.label }}</span>
              <UIcon name="i-lucide-arrow-up-right" class="size-3.5" />
            </NuxtLink>
          </div>
        </article>
      </div>
    </div>

    <div class="mt-6 grid grid-cols-2 items-center gap-x-3 text-xs @min-[350px]:text-[13px] @min-[520px]:grid-cols-3 @min-[650px]:gap-y-2 @min-[900px]:flex @min-[900px]:justify-between @min-[1000px]:text-sm">
      <span class="col-span-full text-muted @min-[520px]:col-span-1">Also included</span>
      <NuxtLink v-for="feature in features" :key="feature.path" :to="docs + feature.path" class="group inline-flex w-fit items-center gap-2 text-muted hover:text-highlighted @max-[650px]:min-h-11">
        <UIcon :name="feature.icon" class="size-4 group-hover:text-green-700 dark:group-hover:text-primary" />
        {{ feature.label }}
      </NuxtLink>
    </div>
  </section>
</template>

<style scoped>
.paper {
  box-shadow: 0 8px 20px -12px rgb(0 0 0 / 0.18);
}

.editor.h4-card {
  border-radius: 0;
  background: none;
  box-shadow: none;
}

.editor :deep(.bg-muted) {
  padding-inline: 0;
  background: none;
}

.editor :deep(.overflow-x-auto) { padding-block: 0.5rem 0; }
.editor :deep(.grid) { width: auto; }
.editor :deep(.font-mono) { font-size: clamp(11px, 3.75cqw, 12px); }
.editor :deep(.code-line) { min-height: 1.5em; padding-inline: 0; line-height: 1.5; }
.editor :deep(.whitespace-pre) { white-space: pre-wrap; overflow-wrap: anywhere; }
</style>
