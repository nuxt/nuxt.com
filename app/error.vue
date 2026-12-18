<script setup lang="ts">
import type { NuxtError } from '#app'

useSeoMeta({
  title: 'Page not found',
  description: 'We are sorry but this page could not be found.'
})

defineProps<{ error: NuxtError }>()

const route = useRoute()

// Only the client-only search palette uses it.
const { data: navigation } = useDocsNavigation({ deferred: true })
const navigationByVersion = computed(() => navigation.value ?? [])
</script>

<template>
  <UApp>
    <div :class="[(route.path.startsWith('/docs/') || route.path.startsWith('/deploy')) && 'root']">
      <Header />

      <LazyErrorNotFound v-if="error.statusCode === 404" />
      <UError v-else :error="error" />

      <AppFooter />

      <ClientOnly>
        <Search :navigation="navigationByVersion" />
      </ClientOnly>
    </div>
  </UApp>
</template>
