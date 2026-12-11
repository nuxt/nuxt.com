<script setup lang="ts">
definePageMeta({
  validate: route => route.name === 'docs-version-errors' && /^\d\.x$/.test(route.params.version),
  heroBackground: false
})

const route = useRoute('docs-version-errors')
const { meta: docsMeta } = useDocsVersion()

const { data: errors } = await useFetch(() => `/api/docs/${route.params.version}/errors.json`)

if (!errors.value?.length) {
  throw createError({ statusCode: 404, statusMessage: 'Page not found', fatal: true })
}

const code = (path: string) => path.split('/').pop()!.toUpperCase()

const sections = computed(() => [
  {
    title: 'Runtime errors',
    description: 'Errors that occur in the browser or during server-side rendering.',
    errors: errors.value!.filter(error => code(error.path).startsWith('E'))
  },
  {
    title: 'Build-time errors',
    description: 'Errors that occur during the Nuxt build process.',
    errors: errors.value!.filter(error => code(error.path).startsWith('B'))
  }
].filter(section => section.errors.length))

const title = 'Error Codes'
const description = 'Reference for Nuxt error codes. Each error and warning includes a unique code prefixed with NUXT_, linking to a detailed explanation and resolution steps.'

useSeoMeta({
  title,
  titleTemplate: `%s · Nuxt v${docsMeta.value.major}`,
  description,
  ogTitle: `${title} · Nuxt v${docsMeta.value.major}`,
  ogDescription: description
})

if (import.meta.server) {
  defineOgImage('Docs.takumi', {
    headline: 'Docs',
    title,
    description
  })
}
</script>

<template>
  <UContainer>
    <DocsVersionAlert />
    <UPage>
      <UPageHeader :title="title" :description="description" />

      <UPageBody>
        <div v-for="section in sections" :key="section.title" class="mb-12">
          <h2 class="text-xl font-semibold text-highlighted">
            {{ section.title }}
          </h2>
          <p class="mt-1 text-muted">
            {{ section.description }}
          </p>
          <ul class="mt-6 divide-y divide-default border-y border-default">
            <li v-for="error in section.errors" :key="error.path">
              <NuxtLink :to="error.path" class="group flex items-baseline gap-4 py-3 rounded-md outline-primary/25 focus-visible:outline-3">
                <code class="shrink-0 text-sm font-mono text-primary">{{ code(error.path) }}</code>
                <span class="text-default group-hover:text-highlighted group-focus-visible:text-highlighted">{{ error.title }}</span>
              </NuxtLink>
            </li>
          </ul>
        </div>
      </UPageBody>
    </UPage>
  </UContainer>
</template>
