<script setup lang="ts">
import type { ContentNavigationLink } from '@nuxt/ui/runtime/types/content.js'

definePageMeta({
  heroBackground: 'opacity-80 -z-10'
})

const { filteredAgencies, fetchList, services, regions } = useEnterpriseAgencies()

const { data: page } = await useAsyncData('agencies-landing', () => useContent('site').get('/enterprise/agencies'))
if (!page.value) {
  throw createError({ statusCode: 404, statusMessage: 'Page not found', fatal: true })
}

const pageData = computed(() => page.value!.data)

const title = pageData.value.head?.title || pageData.value.title
const description = pageData.value.head?.description || pageData.value.description
useSeoMeta({
  titleTemplate: '%s',
  title,
  description,
  ogDescription: description,
  ogTitle: title
})
useCanonical()

defineOgImage('Docs.takumi', {
  headline: 'Enterprise',
  title,
  description
})

const navigation = computed(() => {
  return [
    { title: 'Technical Expertise', children: services.value, path: '/enterprise/agencies' },
    { title: 'Locations', children: regions.value, path: '/enterprise/agencies' }
  ] as unknown as ContentNavigationLink[]
})

await fetchList()
</script>

<template>
  <UPage v-if="pageData">
    <UPageHero
      :title="pageData.title"
      :description="pageData.description"
      :links="pickLinks(pageData.links)"
    />

    <UContainer>
      <UPage>
        <template #left>
          <UPageAside>
            <UContentNavigation highlight :navigation="navigation" :collapsible="false" />
          </UPageAside>
        </template>

        <UPageBody>
          <UPageGrid v-if="filteredAgencies?.length" class="lg:grid-cols-2">
            <UPageCard
              v-for="(agency, index) in filteredAgencies"
              :key="index"
              variant="subtle"
              :to="agency.path"
              :title="agency.title"
              :description="agency.description"
            >
              <template #leading>
                <UColorModeAvatar
                  :light="agency.logo.light"
                  :dark="agency.logo.dark"
                  :alt="agency.location.title"
                  size="lg"
                  class="rounded-none bg-transparent"
                />
              </template>

              <template #footer>
                <UBadge :label="agency.location.title" color="neutral" variant="subtle" />
              </template>
            </UPageCard>
          </UPageGrid>

          <EmptyCard v-else label="No agency matches your criteria for now.">
            <UButton
              label="Clear filters"
              color="neutral"
              variant="subtle"
              trailing-icon="i-lucide-circle-x"
              size="md"
              @click="$router.replace({ path: $route.path })"
            />
            <UButton
              to="https://opencollective.com/nuxtjs/contribute/agency-partner-93555"
              target="_blank"
              color="neutral"
              size="md"
              label="Become a partner"
            />
          </EmptyCard>
        </UPageBody>
      </UPage>
    </UContainer>
  </UPage>
</template>
