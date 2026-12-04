<script setup lang="ts">
const ic = 'font-mono text-[0.9em] px-1.5 py-0.5 rounded-md bg-elevated border border-default text-highlighted'
const pill = 'font-mono text-[0.88em] px-1.5 py-0.5 rounded-md bg-elevated border border-default text-highlighted'
</script>

<template>
  <AgentsLabH4Section
    id="markdown"
    label="markdown"
    title="Markdown for every page"
    lede="Agents that ask get Markdown instead of HTML."
  >
    <template #left>
      <div class="flex flex-col gap-4">
        <!-- Request: browser -->
        <div class="flex h-[104px] flex-col justify-between rounded-xl border border-default bg-muted/40 p-4">
          <div class="flex items-center gap-1.5">
            <span class="size-2 rounded-full bg-[var(--seam-ink-3)]" />
            <span class="size-2 rounded-full bg-[var(--seam-ink-3)]" />
            <span class="size-2 rounded-full bg-[var(--seam-ink-3)]" />
            <span class="ms-auto font-mono text-[11px] uppercase tracking-[0.08em] text-dimmed">text/html</span>
          </div>
          <div class="flex h-9 min-w-0 items-center gap-2 rounded-md border border-default bg-default px-3 font-mono text-[12px] text-muted">
            <UIcon
              name="i-lucide-lock"
              class="size-3.5 shrink-0 text-dimmed"
            />
            <span class="truncate">nuxt.com/docs/4.x/getting-started/data-fetching</span>
          </div>
        </div>

        <!-- Rendered document -->
        <div class="h4-card rounded-xl border border-default bg-[var(--seam-surface)] px-5 sm:px-6">
          <div class="relative flex h-14 items-center border-b border-dashed border-default">
            <h3 class="font-heading text-[26px] font-medium tracking-[-0.02em] text-highlighted">
              Data fetching
            </h3>
            <span class="absolute end-0 font-mono text-[10px] text-dimmed">h1</span>
          </div>
          <div class="relative flex h-[148px] items-center border-b border-dashed border-default">
            <p class="pe-6 text-[15px]/[1.65] text-default">
              Nuxt comes with two composables and a built-in library to perform data-fetching in browser or server environments: <code :class="pill">useFetch</code>, <code :class="pill">useAsyncData</code> and <code :class="pill">$fetch</code>.
            </p>
            <span class="absolute end-0 top-3 font-mono text-[10px] text-dimmed">p</span>
          </div>
          <div class="relative flex h-[120px] items-center">
            <div class="w-full rounded-md border border-default bg-muted/60 px-3 py-3 font-mono text-[12px]/[20px] text-highlighted">
              <span class="text-muted">const</span> { data } = <span class="text-muted">await</span> <span class="text-primary">useFetch</span>('/api/modules')
            </div>
            <span class="absolute end-0 top-3 font-mono text-[10px] text-dimmed">pre</span>
          </div>
        </div>
      </div>
    </template>

    <template #right>
      <div class="flex min-w-0 flex-col gap-4">
        <!-- Request: terminal -->
        <div class="flex h-[104px] min-w-0 flex-col justify-between rounded-xl border border-default bg-muted/40 p-4">
          <div class="flex items-center gap-2">
            <UIcon
              name="i-lucide-square-terminal"
              class="size-3.5 text-dimmed"
            />
            <span class="font-mono text-[11px] uppercase tracking-[0.08em] text-dimmed">Terminal</span>
            <span class="ms-auto font-mono text-[11px] uppercase tracking-[0.08em] text-primary">text/markdown</span>
          </div>
          <pre class="overflow-x-auto font-mono text-[12px]/[20px] text-highlighted"><span class="text-dimmed">$ </span>curl -H <span class="text-primary">'Accept: text/markdown'</span> \
  https://nuxt.com/docs/4.x/getting-started/data-fetching</pre>
        </div>

        <!-- The same document, as Markdown, row-aligned -->
        <div class="h4-card rounded-xl border border-default bg-muted/40 px-5 font-mono text-[13px]/[22px] text-default sm:px-6">
          <div class="flex h-14 items-center border-b border-dashed border-default">
            <span><span class="text-primary"># </span><span class="text-highlighted">Data fetching</span></span>
          </div>
          <div class="flex h-[148px] items-center border-b border-dashed border-default">
            <p>
              Nuxt comes with two composables and a built-in library to perform data-fetching in browser or server environments: <span class="text-primary">`</span>useFetch<span class="text-primary">`</span>, <span class="text-primary">`</span>useAsyncData<span class="text-primary">`</span> and <span class="text-primary">`</span>$fetch<span class="text-primary">`</span>.
            </p>
          </div>
          <div class="flex h-[120px] min-w-0 items-center">
            <pre class="min-w-0 overflow-x-auto text-[12px]/[20px]"><span class="text-primary">```ts</span>
const { data } = await useFetch('/api/modules')
<span class="text-primary">```</span></pre>
          </div>
        </div>
      </div>
    </template>

    <template #below>
      <div class="grid gap-4 lg:grid-cols-2 lg:items-center">
        <p class="text-[15px]/[1.65] text-default lg:pe-12">
          <code :class="ic">nuxt-agent-discovery</code> serves each page as Markdown to agents that ask, plus discovery documents, <code :class="ic">sitemap.md</code> and a <code :class="ic">robots.txt</code> AI policy. nuxt.com runs on it.
        </p>
        <UButton
          to="/modules/agent-discovery"
          label="See the module"
          variant="link"
          trailing-icon="i-lucide-arrow-right"
          class="justify-self-start px-0 min-h-11 text-[15px] lg:ms-12"
        />
      </div>
    </template>
  </AgentsLabH4Section>
</template>
