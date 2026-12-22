<script setup lang="ts">
import type { Module } from '#shared/types'
import { ProseCodeTree, ProsePre } from '#components'

definePageMeta({
  heroBackground: '-z-10'
})

const [{ data: page }, { data: officialModules }, { data: showcase }, { data: sponsorGroups }, { data: ossPartners }] = await Promise.all([
  useAsyncData('index', () => useContent('site').get('/')),
  useFetch('/api/v1/modules', {
    key: 'official-modules',
    // Only what `ModuleItem` reads: the payload carries every module object otherwise.
    transform: (res: { modules: Module[], stats: Stats }) => res.modules
      .filter(module => module.type === 'official')
      .sort((a, b) => b.stats!.stars - a.stats!.stars)
      .map(({ name, npm, description, icon, category, type, sponsor, repo, website, health, stats }) => ({
        name, npm, description, icon, category, type, sponsor, repo, website, health,
        stats: { version: stats!.version, downloads: stats!.downloads, stars: stats!.stars, publishedAt: stats!.publishedAt, createdAt: stats!.createdAt }
      }) as Module)
  }),
  useAsyncData('showcase-home', async () => {
    const doc = await useContent('site').get('/showcase')
    // The carousel shows the first 10 websites.
    return { websites: (doc?.data.websites as any[]).slice(0, 10).map(({ name, url }) => ({ name, url })) }
  }),
  useFetch('/api/sponsors', {
    key: 'sponsors-home',
    transform(sponsors: SponsorsByTier) {
      return Object.entries(sponsors)
        .filter(([tier, sponsors]) => ['diamond', 'platinum', 'gold'].includes(tier) && sponsors.length > 0)
        .map(([tier, sponsors]) => ({
          tier,
          sponsors: sponsors.map(s => ({
            sponsorName: s.sponsorName,
            sponsorLogo: s.sponsorLogo,
            sponsorUrl: s.sponsorUrl,
            sponsorDescription: s.sponsorDescription,
            since: s.since
          }))
        }))
    }
  }),
  useAsyncData('oss-partners-home', async () => {
    const doc = await useContent('site').get('/sponsors')
    return (doc?.data.partners as OssPartnersSection | undefined) ?? null
  })
])

const pageData = computed(() => page.value?.data)

// Merge via computed, not mutation: useFetch `data` is a shallowRef (Nuxt 4
// default), so writing module.health in place would not trigger a re-render.
const { health } = useModuleHealth()
// The health map loads on the client only: merge it once the modules section hydrated, or its server
// HTML (without the health badges) would not match.
// The features fade in once their section hydrates, which happens as it scrolls into view. CSS, not
// `<Motion>`: motion-v would be the homepage's largest preloaded dependency for this one effect.
const featuresRevealed = ref(false)
const modulesHydrated = ref(false)
const officialModulesWithHealth = computed(() =>
  (officialModules.value || []).map(m => ({ ...m, health: (modulesHydrated.value && health.value[m.name]) || m.health || null }))
)

const stats = useStats()
const { track } = useAnalytics()

const videoModalOpen = ref(false)

function openVideoModal() {
  track('Video Modal Opened')
  videoModalOpen.value = true
}

const title = 'Nuxt: The Full-Stack Vue Framework'
const description = 'Build fast, production-ready web apps with Vue. File-based routing, auto-imports, and server-side rendering — all configured out of the box.'

useSeoMeta({
  titleTemplate: '%s',
  title,
  description
})
useCanonical('/raw/index.md')

if (import.meta.server) {
  useSeoMeta({
    ogTitle: title,
    ogDescription: description
  })
  defineOgImage('Landing.takumi')

  useSchemaOrg([
    defineSoftwareApp({
      name: 'Nuxt',
      description,
      operatingSystem: 'Cross-platform',
      applicationCategory: 'DeveloperApplication',
      offers: { '@type': 'Offer', 'price': '0', 'priceCurrency': 'USD' }
    })
  ])
}

const tabs = computed(() => pageData.value?.hero.tabs.map(tab => ({
  label: tab.title,
  icon: tab.icon,
  content: tab.content
})))

const activeBundlerIndex = ref(0)

const groupedFoundationItems = computed(() => {
  const result = [] as Array<{
    id: string
    // TODO: make these types better
    item?: any
    items?: any[]
    classes: string
  }>
  const bundlers = {
    id: 'bundler',
    items: [],
    classes: 'rounded-none'
  }

  pageData.value.foundation.items.forEach((item, index) => {
    if (item.id === 'bundler') {
      bundlers.items.push(item)
    } else {
      const borderClasses = index === 0
        ? 'max-sm:rounded-t-lg max-sm:rounded-b-none sm:rounded-s-lg sm:rounded-e-none'
        : index === pageData.value.foundation.items.length - 1
          ? 'max-sm:rounded-t-none max-sm:rounded-b-lg sm:rounded-s-none sm:rounded-e-lg'
          : 'rounded-none'

      result.push({
        id: item.id,
        item: item,
        classes: `${borderClasses} ${item.gradient}`
      })
    }
  })

  if (bundlers.items.length > 0) {
    result.splice(1, 0, bundlers)
  }

  return result
})

// Embla writes inline transforms on init, which @nuxt/hints flags as a hydration mismatch.
const isMounted = useMounted()

useNuxtBirthday()

const FairyLights = defineAsyncComponent(() => import('fairy-lights/vue'))
const showLights = ref(false)

// Check in the browser: the homepage is cached, and the lights aren't needed for first paint.
onNuxtReady(() => {
  showLights.value = new Date().getMonth() === 11 && !!navigator.gpu
})
</script>

<template>
  <div v-if="pageData">
    <FairyLights v-if="showLights" :drop="40" />

    <UPageHero
      class="relative"
      orientation="horizontal"
      :ui="{
        container: '!pb-20 py-24 sm:py-32 lg:py-40',
        title: 'text-5xl sm:text-7xl',
        wrapper: 'lg:min-h-[540px]'
      }"
    >
      <template #headline>
        <HomeBirthdayBadge class="[html:not([data-nuxt-birthday])_&]:hidden" />
        <NuxtLink :to="pageData.hero.cta.to" class="group inline-flex rounded-full outline-primary/25 focus-visible:outline-3 [html[data-nuxt-birthday]_&]:hidden">
          <UBadge variant="subtle" size="lg" class="px-3 relative rounded-full font-semibold dark:hover:bg-primary-400/15 dark:hover:ring-primary-700 group-focus-visible:ring-primary dark:group-focus-visible:ring-primary">
            {{ pageData?.hero.cta.label }}
            <UIcon
              v-if="pageData?.hero.cta.icon"
              :name="pageData?.hero.cta.icon"
              class="size-4 pointer-events-none"
            />
          </UBadge>
        </NuxtLink>
      </template>

      <template #title>
        The Full-Stack<br><span class="text-primary">Vue Framework</span>
      </template>

      <template #description>
        {{ pageData?.hero.description }}
      </template>

      <template #links>
        <div class="flex flex-col gap-4">
          <div class="flex items-center flex-wrap gap-2">
            <UButton to="/docs/getting-started/installation" size="xl">
              Get started
            </UButton>
            <UButton size="xl" color="neutral" variant="subtle" trailing-icon="i-lucide-play-circle" @click="openVideoModal">
              Nuxt in 100 seconds
            </UButton>
          </div>
          <UInputCopy value="npm create nuxt@latest" label="npm create nuxt@latest" size="xl" />
        </div>

        <UModal v-model:open="videoModalOpen" :ui="{ content: 'sm:max-w-4xl lg:max-w-5xl aspect-[16/9]' }">
          <template #content>
            <div class="p-3 h-full">
              <iframe
                width="100%"
                height="100%"
                src="https://www.youtube-nocookie.com/embed/dCxSsr5xuL8"
                title="Nuxt in 100 Seconds by Fireship"
                frameborder="0"
                allow="accelerometer; autoplay; clipboard-write; encrypted-media; gyroscope; picture-in-picture; web-share"
                allowfullscreen
              />
            </div>
          </template>
        </UModal>
      </template>

      <UPageCard
        class="overflow-auto lg:absolute [@media(min-width:2400px)]:relative lg:-mt-16 [@media(min-width:2400px)]:mt-8 right-0 [@media(min-width:2400px)]:right-auto w-screen lg:w-[calc(50%-2rem)] [@media(min-width:2400px)]:w-full lg:max-w-[800px] [@media(min-width:2400px)]:mx-auto rounded-none lg:rounded-l-[calc(var(--ui-radius)*4)] [@media(min-width:2400px)]:rounded-2xl -mx-4 sm:-mx-6 lg:mx-0"
        variant="subtle"
        :ui="{ container: 'sm:pt-4.5 lg:pr-0 [@media(min-width:2400px)]:px-6 w-full' }"
      >
        <UTabs
          :items="tabs"
          color="neutral"
          :ui="{
            list: 'px-0 bg-transparent lg:pr-4 overflow-x-auto',
            trigger: 'group data-[state=active]:text-highlighted shrink-0 in-[[data-slot=list]:not(:has([data-slot=indicator]))]:data-[state=active]:before:bg-default',
            indicator: 'bg-default',
            leadingIcon: 'group-data-[state=active]:text-primary size-4 hidden sm:inline-flex',
            content: 'lg:h-[450px] bg-default [@media(min-width:2400px)]:border-e [@media(min-width:2400px)]:border-default [@media(min-width:2400px)]:rounded-l-[calc(var(--ui-radius)*1.5)]'
          }"
        >
          <template #content="{ item, index }">
            <MarkdownDocument :key="index" :value="(item as any).content" :components="{ ProseCodeTree, ProsePre }" />
          </template>
        </UTabs>
      </UPageCard>
    </UPageHero>
    <UPageSection :ui="{ container: '!pt-0' }">
      <div>
        <h2 class="mb-4">
          <NuxtLink to="/showcase" class="group inline-flex items-center gap-1.5 rounded-md text-lg font-medium text-muted transition-colors hover:text-highlighted focus-visible:text-highlighted outline-primary/25 focus-visible:outline-3">
            {{ pageData?.logos.title }}
            <UIcon name="i-lucide-arrow-right" class="size-4 opacity-0 -translate-x-1 transition-[opacity,translate] duration-200 group-hover:opacity-100 group-hover:translate-x-0 group-focus-visible:opacity-100 group-focus-visible:translate-x-0 pointer-coarse:opacity-100 pointer-coarse:translate-x-0" />
          </NuxtLink>
        </h2>
        <HomeLogoCarousel :companies="pageData.logos.companies" />
      </div>
    </UPageSection>
    <!-- Sections below the hero hydrate when they scroll into view: hydrating the whole page at once
         is one long main-thread task, most of it in components nobody sees on load. -->
    <LazyUPageSection
      hydrate-on-visible
      :title="pageData?.features.title"
      :description="pageData?.features.description"
      :ui="{
        title: 'text-left',
        description: 'text-left',
        root: 'bg-linear-to-b border-t border-default from-muted dark:from-muted/40 to-default',
        features: 'xl:grid-cols-4 lg:gap-10'
      }"
      @hydrated="featuresRevealed = true"
    >
      <template #features>
        <li
          v-for="(feature, index) in (pageData.features.features as any[])"
          :key="feature.title"
          :class="featuresRevealed && 'feature-reveal'"
          :style="{ animationDelay: `${index * 100}ms` }"
        >
          <UPageFeature
            v-bind="pickFeature(feature)"
            orientation="vertical"
          />
        </li>
        <li
          class="flex flex-col justify-center gap-4 p-4 bg-muted/50 h-full"
          :class="featuresRevealed && 'feature-reveal'"
          :style="{ animationDelay: `${pageData.features.features.length * 100}ms` }"
        >
          <span class="text-lg font-semibold">
            {{ pageData.features.cta.title }}
          </span>
          <div>
            <UButton :to="pageData.features.cta.to" :label="pageData.features.cta.label" trailing :icon="pageData.features.cta.icon" />
          </div>
        </li>
      </template>
    </LazyUPageSection>

    <LazyUPageCTA
      hydrate-on-visible
      :description="pageData.testimonial.quote"
      variant="subtle"
      class="rounded-none"
      :ui="{
        container: 'sm:py-12 lg:py-12 sm:gap-8',
        description: 'text-base! text-balance before:content-[open-quote] before:text-5xl before:mr-1 before:leading-0 before:inline-block before:transform before:translate-y-4 before:align-baseline before:text-dimmed after:content-[close-quote] after:text-5xl after:leading-0 after:ml-1 after:inline-block after:transform after:translate-y-7 after:align-baseline after:text-dimmed'
      }"
    >
      <UUser
        v-bind="pickUser(pageData.testimonial.author)"
        size="xl"
        class="justify-center"
      />
    </LazyUPageCTA>

    <LazyUPageSection
      hydrate-on-visible
      :ui="{
        root: 'bg-linear-to-b border-t border-default from-muted dark:from-muted/40 to-default'
      }"
    >
      <template #title>
        <LazyMarkdown :value="pageData.foundation.title" unwrap="p" hydrate-never />
      </template>
      <template #description>
        <LazyMarkdown :value="pageData.foundation.description" unwrap="p" hydrate-never />
      </template>

      <div class="grid grid-cols-1 sm:grid-cols-3">
        <template v-for="(group, groupIndex) in groupedFoundationItems" :key="groupIndex">
          <UPageCard
            v-if="group.id !== 'bundler'"
            :title="group.item.title"
            :description="group.item.description"
            class="h-full"
            :ui="{
              root: `${group.classes} ring-0 border border-default ${groupIndex === 0 ? 'sm:border-r-0 max-sm:border-b-0' : groupIndex === groupedFoundationItems.length - 1 ? 'sm:border-l-0 max-sm:border-t-0' : 'max-sm:border-y-0'}`,
              title: 'text-lg font-semibold'
            }"
          >
            <template #leading>
              <UIcon :name="group.item.logo" class="size-6" />
            </template>
            <ULink :to="group.item.link.to" :style="{ color: group.item.color }">
              {{ group.item.link.label }}
            </ULink>
          </UPageCard>

          <UPageCard
            v-else
            :title="group.items[activeBundlerIndex].title"
            :description="group.items[activeBundlerIndex].description"
            class="h-full ring-0 border border-default"
            :ui="{
              root: `${group.classes} ${group.items[activeBundlerIndex].gradient}`,
              title: 'text-lg font-semibold'
            }"
          >
            <template #leading>
              <div class="flex items-center space-x-2">
                <div
                  v-for="(bundler, bIndex) in group.items"
                  :key="bIndex"
                  class="size-7 justify-center inline-flex items-end"
                >
                  <button
                    type="button"
                    :aria-label="bundler.title"
                    :aria-pressed="bIndex === activeBundlerIndex"
                    class="group inline-flex cursor-pointer rounded-sm outline-primary/25 focus-visible:outline-3"
                    @click="activeBundlerIndex = bIndex"
                  >
                    <UIcon
                      :name="bundler.logo"
                      class="transition-all duration-150 ease-in-out"
                      :class="bIndex === activeBundlerIndex
                        ? 'size-7 opacity-100'
                        : 'size-6 opacity-50 grayscale group-hover:size-7 group-focus-visible:size-7'"
                    />
                  </button>
                </div>
              </div>
            </template>
            <ULink
              :to="group.items[activeBundlerIndex].link.to"
              :style="{ color: group.items[activeBundlerIndex].color }"
            >
              {{ group.items[activeBundlerIndex].link.label }}
            </ULink>
          </UPageCard>
        </template>
      </div>
    </LazyUPageSection>

    <LazyUPageSection
      hydrate-on-visible
      :title="pageData.stats.title"
      :description="pageData.stats.description"
      class="relative"
      :ui="{
        root: 'bg-linear-to-b border-t border-default from-muted dark:from-muted/40 to-default'
      }"
    >
      <div class="flex flex-col md:flex-row gap-4">
        <div class="md:w-1/4 flex flex-col gap-4">
          <UPageCard class="flex-1" variant="subtle" :to="`https://npmx.dev/package-stats/nuxt/v/${stats.version}?granularity=monthly`">
            <div class="flex items-center gap-3">
              <div class="rounded-lg bg-default p-2 flex items-center justify-center border border-default">
                <UIcon name="i-simple-icons-npm" class="text-red-500 size-6" />
              </div>
              <div class="flex flex-col">
                <span class="font-semibold text-lg text-highlighted">
                  {{ formatNumber(stats.monthlyDownloads) }}
                </span>
                <p class="text-sm">
                  Monthly downloads
                </p>
              </div>
            </div>
          </UPageCard>

          <UPageCard class="flex-1" variant="subtle" to="https://go.nuxt.com/github">
            <div class="flex items-center gap-2">
              <div class="rounded-lg bg-default p-2 flex items-center justify-center border border-default">
                <UIcon name="i-simple-icons-github" class="size-6" />
              </div>
              <div class="flex flex-col">
                <span class="font-semibold text-lg text-highlighted">
                  {{ formatNumber(stats.stars) }}
                </span>
                <p class="text-sm">
                  GitHub Stars
                </p>
              </div>
            </div>
          </UPageCard>
        </div>

        <div class="md:w-1/2">
          <UPageCard class="h-full" variant="subtle" to="https://go.nuxt.com/github">
            <div class="flex flex-col items-center justify-around h-full">
              <span class="text-xl font-semibold">
                {{ pageData.stats.community.title }}
              </span>
              <p class="text-muted text-center">
                {{ pageData.stats.community.description }}
              </p>
              <UButton class="mt-4 w-fit" v-bind="pickLink(pageData.stats.cta)" />
            </div>
          </UPageCard>
        </div>

        <div class="md:w-1/4 flex flex-col gap-4">
          <UPageCard class="flex-1" variant="subtle" to="https://go.nuxt.com/x">
            <div class="flex items-center gap-2">
              <div class="rounded-lg bg-default p-2 flex items-center justify-center border border-default">
                <UIcon name="i-simple-icons-x" class="size-6" />
              </div>
              <div class="flex flex-col">
                <span class="font-medium">
                  {{ pageData.stats.x }}
                </span>
                <p>Followers</p>
              </div>
            </div>
          </UPageCard>

          <UPageCard class="flex-1" variant="subtle" to="https://go.nuxt.com/discord">
            <div class="flex items-center gap-2">
              <div class="rounded-lg bg-default p-2 flex items-center justify-center border border-default">
                <UIcon name="i-simple-icons-discord" class="text-indigo-400 size-6" />
              </div>
              <div class="flex flex-col">
                <span class="font-medium">
                  {{ pageData.stats.discord }}
                </span>
                <p>Members</p>
              </div>
            </div>
          </UPageCard>
        </div>
      </div>
    </LazyUPageSection>

    <LazyUPageSection
      hydrate-on-visible
      :description="pageData.modules.description"
      :links="pickLinks(pageData.modules.links)"
      :ui="{
        root: 'bg-linear-to-b border-t border-default from-muted dark:from-muted/40 to-default',
        title: 'text-left',
        description: 'text-left',
        links: 'justify-start'
      }"
      @hydrated="modulesHydrated = true"
    >
      <template #title>
        <LazyMarkdown :value="pageData.modules.title" unwrap="p" hydrate-never />
      </template>
      <UCarousel
        v-slot="{ item }"
        dots
        wheel-gestures
        arrows
        :items="officialModulesWithHealth"
        :active="isMounted"
        class="min-w-0"
        :ui="{
          container: 'ms-0 items-stretch',
          item: 'min-w-0 shrink-0 sm:basis-1/3 p-2',
          arrows: 'hidden 2xl:block'
        }"
      >
        <ModuleItem :module="item" :show-badge="false" :is-added="false" :show-add-button="false" class="min-h-full" />
      </UCarousel>
    </LazyUPageSection>

    <LazyUPageSection
      hydrate-on-visible
      :title="pageData.deploy.title"
      :description="pageData.deploy.description"
      :links="pickLinks(pageData.deploy.links)"
      orientation="horizontal"
      :ui="{
        root: 'bg-linear-to-b border-t border-default from-muted dark:from-muted/40 to-default'
      }"
    >
      <NuxtImg
        src="/assets/landing/deploy.svg"
        width="512"
        height="439"
        :alt="pageData.deploy.title"
        class="mx-auto max-w-lg sm:w-full w-full"
        loading="lazy"
      />
    </LazyUPageSection>

    <LazyUPageSection
      hydrate-on-visible
      :title="pageData.contributors.title"
      :description="pageData.contributors.description"
      :links="pickLinks(pageData.contributors.links)"
      orientation="horizontal"
      reverse
      :ui="{
        root: 'bg-linear-to-b border-t border-default from-muted dark:from-muted/40 to-default'
      }"
    >
      <HomeSectionContributors />
    </LazyUPageSection>

    <LazyUPageSection
      id="showcaseData"
      hydrate-on-visible
      headline="Showcase"
      title="Real-world Web Applications built with Nuxt"
      :links="[{
        label: 'View all websites',
        to: '/showcase',
        color: 'neutral',
        size: 'md'
      }]"
      class="overflow-hidden border-x border-t border-default"
      :ui="{
        title: 'max-w-2xl mx-auto',
        container: 'relative'
      }"
    >
      <div aria-hidden="true" class="block absolute z-[-1] border-x border-default inset-0 mx-4 sm:mx-6 lg:mx-8" />
      <UCarousel
        v-slot="{ item }"
        loop
        dots
        wheel-gestures
        arrows
        :autoplay="{ delay: 3000 }"
        :items="showcase?.websites ?? []"
        :active="isMounted"
        class="min-w-0"
        :ui="{
          item: 'basis-full sm:basis-1/2',
          container: 'py-2',
          arrows: 'hidden 2xl:block'
        }"
      >
        <UPageCard
          :to="item.url"
          target="_blank"
          variant="subtle"
          class="group rounded-none sm:rounded-lg"
          :ui="{
            container: 'p-2 sm:p-4',
            title: 'flex items-center gap-1'
          }"
        >
          <template #title>
            <span>
              {{ item.name }}
            </span>
            <UIcon name="i-lucide-arrow-up-right" class="opacity-0 group-hover:opacity-100 transition-opacity duration-150 ease-in-out text-primary" />
          </template>
          <NuxtImg
            :src="getWebsiteScreenShotUrl(item)"
            :alt="item.name"
            width="646"
            height="363"
            sizes="587px sm:445px lg:646px"
            format="webp"
            class="rounded-none sm:rounded-lg w-full border border-default aspect-video"
            loading="lazy"
          />
        </UPageCard>
      </UCarousel>
    </LazyUPageSection>

    <LazyUPageSection
      hydrate-on-visible
      :title="pageData.sponsors.title"
      :description="pageData.sponsors.description"
      :links="pickLinks(pageData.sponsors.links)"
      class="relative"
      :ui="{
        root: 'bg-linear-to-b border-t border-default from-muted dark:from-muted/40 to-default',
        container: 'py-12 sm:py-16 lg:py-20'
      }"
    >
      <div class="space-y-6">
        <div class="border border-default rounded-lg divide-y divide-default overflow-hidden">
          <div v-for="({ tier, sponsors }) of sponsorGroups" :key="tier" class="relative">
            <UBadge color="neutral" variant="subtle" class="absolute top-3 left-3 z-10 capitalize pointer-events-none">
              {{ tier }}
            </UBadge>
            <SponsorsGrid :sponsors="sponsors" :featured="tier === 'diamond'" :columns="tier === 'diamond' ? 2 : 3" />
          </div>
        </div>

        <div v-if="ossPartners?.items?.length" class="border border-default rounded-lg overflow-hidden">
          <div class="flex items-center justify-between gap-4 px-4 py-2.5 border-b border-default bg-muted/30">
            <div class="flex items-center gap-2.5 min-w-0">
              <UBadge color="neutral" variant="subtle" class="shrink-0">
                {{ ossPartners.title }}
              </UBadge>
              <p v-if="ossPartners.description" class="text-xs text-muted truncate hidden sm:block">
                {{ ossPartners.description }}
              </p>
            </div>
            <NuxtLink
              to="/sponsors#oss-partners"
              class="group inline-flex items-center gap-1 shrink-0 rounded-sm text-xs font-medium text-muted hover:text-highlighted focus-visible:text-highlighted transition-colors outline-primary/25 focus-visible:outline-3"
            >
              Learn more
              <UIcon name="i-lucide-arrow-right" class="size-3.5 transition-transform group-hover:translate-x-0.5" />
            </NuxtLink>
          </div>
          <OssPartnersGrid :partners="ossPartners.items" />
        </div>
      </div>
    </LazyUPageSection>
  </div>
</template>

<style scoped>
.feature-reveal {
  animation: feature-reveal 0.5s var(--ease-snappy) backwards;
}

@keyframes feature-reveal {
  from {
    opacity: 0;
    transform: translateY(10px);
  }
}

@media (prefers-reduced-motion: reduce) {
  .feature-reveal {
    animation: none;
  }
}
</style>
