<script setup lang="ts">
import type { ContentShas } from '#shared/types'
import { searchInstanceKeys } from '#shared/utils/content'

const colorMode = useColorMode()
const route = useRoute()
const { isAgentEnabled } = useNuxtAgent()
const { enabled: aiEnabled } = useAiFeatures()
const isChatRoute = computed(() => route.path.startsWith('/dashboard/chat') || route.path.startsWith('/admin/analytics'))
const showAgent = computed(() => isAgentEnabled.value && !isChatRoute.value)

const { version: docsVersion } = useDocsVersion()
const { track } = useAnalytics()

const color = computed(() => colorMode.value === 'dark' ? '#020420' : 'white')

defineShortcuts({
  d: {
    handler: () => {
      colorMode.preference = colorMode.value === 'dark' ? 'light' : 'dark'
    }
  }
})

watch(() => colorMode.preference, (newMode, oldMode) => {
  if (oldMode && newMode !== oldMode) {
    track('Color Mode Changed', { mode: newMode })
  }
})

const locale = useDocsLocale()

// Docs pages await their own call, which server-renders it for them.
const { data: navigation } = useDocsNavigation({ deferred: true })

const searchKeys = computed(() => searchInstanceKeys(docsVersion.value))
// Client-only: an SSR value gets baked into the page's ISR entry and would pin search to a stale commit.
const { data: searchShas } = useAsyncData(
  // A `computed()` key, not a getter: `experimental.extractAsyncDataHandlers` takes the first arrow
  // function as the handler, so a getter key is extracted instead (NUXT_E3008 in production).
  computed(() => `content-heads:${searchKeys.value.join(',')}`),
  () => $fetch<ContentShas>('/api/content/heads', {
    query: { keys: searchKeys.value.join(',') }
  }).catch((error) => {
    console.error('[search] could not resolve the content heads', error)
    return null
  }),
  { server: false, watch: [searchKeys] }
)

// The Markdown version the page links to with `useCanonical()`, as served for "Copy page".
const markdownLink = () => document.querySelector<HTMLLinkElement>('link[rel="alternate"][type="text/markdown"]')
useAgentTool(defineAgentTool({
  name: 'get_page_markdown',
  description: 'Get the page the user is reading as Markdown. Use when the user asks about this page, to summarize, quote or explain it.',
  inputSchema: { type: 'object', properties: {} },
  annotations: { readOnlyHint: true },
  // Fetched from this origin: the link points to the production site, also on previews.
  execute: (_input, { signal }) => $fetch<string>(new URL(markdownLink()!.href).pathname, { signal })
}), { enabled: () => !!markdownLink() })

useHead({
  titleTemplate: title => title ? `${title} · Nuxt` : 'Nuxt: The Intuitive Web Framework',
  meta: [
    { key: 'theme-color', name: 'theme-color', content: color }
  ],
  htmlAttrs: {
    'data-ai': computed(() => aiEnabled.value ? undefined : 'off')
  },
  // Runs before first paint, so cached pages never flash AI elements the visitor turned off.
  script: [{
    key: 'ai-features',
    tagPosition: 'head',
    innerHTML: `if(/(?:^|;\\s*)${AI_FEATURES_COOKIE}=off(?:;|$)/.test(document.cookie))document.documentElement.dataset.ai='off'`
  }]
})

if (import.meta.server) {
  useHead({
    meta: [
      { name: 'viewport', content: 'width=device-width, initial-scale=1' }
    ],
    link: [
      { rel: 'icon', type: 'image/png', href: '/icon.png' }
    ],
    htmlAttrs: {
      lang: locale.value ?? 'en'
    }
  })
  useSeoMeta({
    ogSiteName: 'Nuxt',
    ogType: 'website',
    twitterCard: 'summary_large_image',
    twitterSite: 'nuxt_js'
  })
  // Organization identity is provided via `schemaOrg.identity` in
  // nuxt.config.ts so the module can emit a single `#identity` node
  // (instead of a duplicated `#organization` graph entry). The WebSite
  // resolver inherits `url` from siteConfig but not `name`, so we wire
  // it up here against the same source of truth.
  useSchemaOrg([
    defineWebSite({
      name: useSiteConfig().name
    })
  ])
}

const navigationByVersion = computed(() => navigation.value ?? [])

provide('searchShas', searchShas)
</script>

<template>
  <UApp :tooltip="{ delayDuration: 300 }">
    <!-- <NuxtLoadingIndicator color="var(--ui-primary)  /> -->

    <div class="flex">
      <div class="flex-1 min-w-0">
        <NuxtLayout>
          <NuxtPage />
        </NuxtLayout>
      </div>

      <ClientOnly>
        <template v-if="showAgent">
          <LazyAgentFloatingInput />
          <LazyAgentPanel />
        </template>
      </ClientOnly>
    </div>

    <ClientOnly>
      <Search :navigation="navigationByVersion" />
    </ClientOnly>
  </UApp>
</template>

<style>
@media (min-width: 1024px) {
  .root {
    --ui-header-height: 112px;
  }
}
</style>
