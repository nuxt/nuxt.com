<script setup lang="ts">
import { models, tasks } from '#build/agent-evals'
import mcp from '#build/mcp-tools.mjs'

definePageMeta({ heroBackground: false })

const title = 'Nuxt for agents'
const description = 'See how file-based routing and typed APIs help coding agents build Nuxt apps. Compare model costs and give agents tools to use your app with MCP and WebMCP.'

useSeoMeta({
  titleTemplate: '%s',
  title,
  description,
  ogDescription: description,
  ogTitle: title
})
useCanonical()
defineOgImage('Docs.takumi', { title, description })

const reducedMotion = usePreferredReducedMotion()

function revealBenchmark(event: Event) {
  const details = event.currentTarget as HTMLDetailsElement
  if (details.open) details.scrollIntoView({ block: 'nearest', behavior: reducedMotion.value === 'reduce' ? 'instant' : 'smooth' })
}
</script>

<template>
  <div class="seam-tokens">
    <AgentsHero />

    <UContainer>
      <AgentsHeading
        id="development"
        index="01"
        title="One file for the page."
        sub="One for the API."
      >
        Ask your agent to add <code>/products</code>. It writes the page in <code>app/pages/</code> and the endpoint in <code>server/api/</code>. Nuxt registers both routes from the file names and auto-imports your existing <code>ProductCard</code>.
      </AgentsHeading>

      <div class="flex flex-col gap-16 lg:gap-20">
        <div class="grid gap-8 lg:gap-10">
          <LazyAgentsSceneLoop hydrate-on-visible />
          <AgentsCostUnwritten />
        </div>

        <div class="grid gap-16 lg:grid-cols-2 lg:gap-y-7">
          <AgentsFrame
            id="connect-your-agent"
            title="Connect your agent to the docs"
            :description="`No need to paste the data fetching guide into chat. Add this URL to your agent’s MCP settings for ${mcp.tools.length} tools to look up docs, modules and releases.`"
            to="#mcp-server"
            link="Nuxt MCP Toolkit"
            class="scroll-mt-24"
          >
            <LazyAgentsSceneConnect hydrate-on-visible />
            <template #footer>
              <UInputCopy value="https://nuxt.com/mcp" class="mt-4 block max-w-[460px]" />
            </template>
          </AgentsFrame>

          <AgentsFrame
            title="The same guide, 96% smaller"
            to="https://nuxt.com/raw/docs/4.x/getting-started/data-fetching.md"
            link="Read the Markdown"
          >
            <template #description>
              The agent reads Markdown without the navigation or scripts. In a terminal, <code>nuxt docs useFetch --no-open</code> searches the docs for your installed version.
            </template>
            <LazyAgentsSceneMarkdown hydrate-on-visible />
          </AgentsFrame>
        </div>

        <div class="grid gap-16 lg:grid-cols-2 lg:gap-y-7">
          <AgentsFrame
            title="Types from the API to the page"
            to="https://github.com/nuxt/nuxt/pull/36238"
            link="Benchmark"
            stage="min-h-[280px]"
          >
            <template #description>
              Rename <code>price</code> in the API and <code>nuxt typecheck</code> flags the old name in Vue. The faster that check runs, the sooner your agent can fix the page.
            </template>
            <LazyAgentsSceneTypecheck hydrate-on-visible />
          </AgentsFrame>

          <AgentsFrame
            title="Trace a failed request to the source"
            to="/docs/errors/e1001"
            link="Error docs"
          >
            <template #description>
              If a product fails to load, <code>nuxt curl /api/products/42</code> finds the running server. Nuxt points to the exact line in your code and lets you copy the error as a prompt.
            </template>
            <LazyAgentsSceneErrors hydrate-on-visible />
          </AgentsFrame>
        </div>
      </div>

      <AgentsHeading
        id="first-try"
        index="02"
        title="Where do agents get stuck?"
      >
        Can an agent move a fetch to the server and still handle loading and errors? That’s one of {{ tasks.length }} Nuxt tasks we gave {{ models.length }} models. We checked each first attempt against hidden tests.
      </AgentsHeading>
      <LazyAgentsSceneEvals hydrate-on-visible />

      <LazyAgentsCostBudget hydrate-on-visible />

      <AgentsFrame
        id="shop-benchmark"
        title="What about a whole app?"
        description="In a separate test, Claude built the same storefront in seven frameworks, from catalog to checkout. Nuxt had the second-lowest API cost with Sonnet and the third-lowest with Opus."
        copy="side"
        class="mt-16 scroll-mt-24 lg:mt-24"
      >
        <AgentsCostShop />
      </AgentsFrame>
    </UContainer>

    <div class="mt-20 lg:mt-28">
      <LazyAgentsInterlude hydrate-on-visible />
    </div>

    <UContainer>
      <AgentsHeading
        id="production"
        index="04"
        title="One page."
        sub="Two ways to read it."
      >
        Here on nuxt.com, <NuxtLink to="/modules/agent-discovery" class="underline decoration-accented underline-offset-4 hover:text-primary">Nuxt Agent Discovery</NuxtLink> serves the docs as Markdown when an agent asks. Drag the slider to see how that works for a product page, then try the tools an agent can use.
      </AgentsHeading>

      <div class="flex flex-col gap-16 lg:gap-20">
        <LazyAgentsStrip :hydrate-on-visible="{ rootMargin: '400px' }" />

        <LazyAgentsSceneMcp :hydrate-on-visible="{ rootMargin: '400px' }" />

        <div id="webmcp" class="scroll-mt-24">
          <AgentsFrame
            title="Share a button’s action with WebMCP"
            to="/docs/guide/ai/webmcp"
            link="WebMCP docs"
            copy="side"
          >
            <template #description>
              With experimental WebMCP enabled in Nuxt 4.7, mark a Vue click handler with <code>@tool</code>. A browser agent can call it only when the button is enabled. Pick a size, then run the simulated agent.
            </template>
            <LazyAgentsSceneWebmcp hydrate-on-visible />
          </AgentsFrame>

          <details class="group mt-8 scroll-mt-20 scroll-mb-6 border-y border-(--hair) text-sm text-muted" @toggle="revealBenchmark">
            <summary class="flex min-h-14 cursor-pointer list-none items-center gap-3 rounded-sm py-3 font-medium text-highlighted hover:text-green-700 focus-visible:outline-primary dark:hover:text-primary [&::-webkit-details-marker]:hidden">
              <span class="me-auto text-balance">How quickly does Nuxt respond to a click?</span>
              <span class="shrink-0 font-mono text-xs text-muted">~10 ms</span>
              <UIcon name="i-lucide-chevron-down" class="size-4 shrink-0 group-open:rotate-180 motion-safe:transition-transform" />
            </summary>
            <div class="grid gap-4 pb-6 md:grid-cols-[1fr_1.5fr] md:gap-12">
              <p class="max-w-prose text-pretty leading-6">
                In <a href="https://frameworks.e18e.dev/run-time/" class="text-default underline decoration-accented underline-offset-4 hover:text-primary">e18e’s interaction benchmark</a>, Nuxt 4.7 ranked second out of ten frameworks for both server-rendered and client-rendered pages.
              </p>
              <AgentsSceneSpeed />
            </div>
          </details>
        </div>
      </div>

      <AgentsHeading
        id="build-ai"
        index="05"
        title="Building AI features with Nuxt"
      >
        We built Nuxi, the assistant on this site, with Nuxt and Nuxt UI. If you’re looking to add something similar to your app, here’s a good place to start.
      </AgentsHeading>
      <AgentsBuildAi class="pb-20 lg:pb-28" />
    </UContainer>
  </div>
</template>

<style scoped>
code {
  color: var(--ui-text-highlighted);
  font-size: 0.9em;
  overflow-wrap: anywhere;
}

.seam-tokens {
  --seam-surface: #ffffff;
  --seam-line: #e4e4e7;
  --seam-ink-1: #18181b;
  --seam-ink-2: #52525b;
  --seam-ink-3: #d4d4d8;
  --seam-on-primary: #0a0a0a;
  --seam-accent: #16a34a;
  --seam-img-1: #f4f4f5;
  --seam-img-2: #e4e4e7;
  --seam-shape: #ffffff;
  --seam-dot: rgb(161 161 170 / 0.35);
  --f-noise: #9aa2ae;
  --f-dot: #d3d8de;
  --f-dim: #6b7280;
  --f-ink: #111418;
  --f-pri: #00a862;
  --f-noise-k: 0.38;
  --hair: color-mix(in oklab, var(--ui-border) 70%, transparent);
  overflow-x: clip;
}

.light .seam-tokens {
  --ui-text-dimmed: var(--ui-color-neutral-500);
  --ui-text-muted: var(--ui-color-neutral-600);
}

.dark .seam-tokens {
  --seam-surface: #121214;
  --seam-line: #26262b;
  --seam-ink-1: #fafafa;
  --seam-ink-2: #a1a1aa;
  --seam-ink-3: #3f3f46;
  --seam-on-primary: #0a0a0a;
  --seam-accent: var(--ui-primary);
  --seam-img-1: #1c1c20;
  --seam-img-2: #27272a;
  --seam-shape: #3f3f46;
  --seam-dot: rgb(82 82 91 / 0.5);
  --f-noise: #6b7380;
  --f-dot: #2b3038;
  --f-dim: #7a838f;
  --f-ink: #e8ebef;
  --f-pri: #00dc82;
  --f-noise-k: 0.25;
  --hair: color-mix(in oklab, var(--ui-border) 75%, transparent);
}
</style>
