<script setup lang="ts">
import type { NuxtError } from '#app'

useSeoMeta({
  title: 'Page not found',
  description: 'We are sorry but this page could not be found.'
})

defineProps<{ error: NuxtError }>()

const route = useRoute()
</script>

<template>
  <UApp>
    <div :class="[(route.path.startsWith('/docs/') || route.path.startsWith('/deploy')) && 'root']">
      <Header />

      <LazyErrorNotFound v-if="error.statusCode === 404" />
      <UError v-else :error="error" />

      <AppFooter />

      <ClientOnly>
        <Search />
      </ClientOnly>
    </div>
  </UApp>
</template>
