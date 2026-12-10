<script setup lang="ts">
import { motion, AnimatePresence } from 'motion-v'
import type { DropdownMenuItem } from '@nuxt/ui'
import type { Module } from '#shared/types'
import { joinURL, withQuery } from 'ufo'
import { resolveModuleCategory } from '#shared/utils/modules'
import { isNavigationFailure, NavigationFailureType } from 'vue-router'
import type { LocationQuery } from 'vue-router'

definePageMeta({
  heroBackground: 'opacity-50',
  middleware: [
    function (to) {
      const category = to.query.category
      if (typeof category === 'string' && resolveModuleCategory(category) !== category) {
        return navigateTo({ ...to, query: { ...to.query, category: resolveModuleCategory(category) } }, { redirectCode: 301 })
      }
    }
  ]
})

const input = useTemplateRef('input')
const modulesToAdd = ref<Module[]>([])
const el = useTemplateRef<HTMLElement>('el')

const route = useRoute()
const router = useRouter()
const { fetchList, filteredModules, q, categories, modules, stats, selectedSort, selectedOrder, selectedCategory, sorts, category, sortBy, orderBy } = useModules()

const filters = { q, category, sortBy, orderBy }

function applyQuery(query: LocationQuery) {
  for (const [key, filter] of Object.entries(filters)) {
    const value = query[key]
    filter.value = typeof value === 'string' ? value : ''
  }
}

// A navigation to `/modules?…` (shared link, back/forward, a link elsewhere) sets the filters.
watch(() => route.query, applyQuery, { immediate: true })

// The router does not see filter changes, so a link to the route it is still on (such as the
// header "Modules" link after a search) is a duplicated navigation that leaves `route.query` unchanged.
const removeAfterEach = router.afterEach((to, _from, failure) => {
  if (isNavigationFailure(failure, NavigationFailureType.duplicated)) applyQuery(to.query)
})
onBeforeUnmount(removeAfterEach)

// Filtering happens in memory, so only mirror the filters in the URL: a router navigation
// would fetch `_payload.json` for this ISR route on every keystroke.
watch(Object.values(filters), () => {
  // Keep unrelated params (e.g. `utm_*`) from the last navigation.
  const query = { ...route.query, ...Object.fromEntries(Object.entries(filters).map(([key, filter]) => [key, filter.value || undefined])) }
  const { fullPath, href } = router.resolve({ path: route.path, query, hash: route.hash })
  // vue-router writes `state.current` back to the URL on the next push, so keep it in sync.
  history.replaceState({ ...history.state, current: fullPath }, '', href)
})

function resetFilters() {
  for (const filter of Object.values(filters)) filter.value = ''
}

// Applies the filters a user would pick, so the page shows what the agent found.
useAgentTool(defineAgentTool<{ query?: string, category?: string, sortBy?: string }>({
  name: 'search_modules',
  description: 'Find Nuxt modules by name, purpose or category, and show them on this page. Use when the user looks for a module to add a feature to their Nuxt app.',
  inputSchema: {
    type: 'object',
    properties: {
      query: { type: 'string', description: 'Words to match in module names and descriptions, such as "auth" or "image".' },
      category: { type: 'string', enum: categories.value.map(c => c.key), description: 'Only modules of this category.' },
      sortBy: { type: 'string', enum: sorts.map(s => s.key), description: 'Sort order, most first. Defaults to official and sponsored modules first.' }
    }
  },
  annotations: { readOnlyHint: true },
  execute({ query, category: categoryKey, sortBy: sortKey }) {
    resetFilters()
    q.value = typeof query === 'string' ? query : ''
    category.value = categories.value.some(c => c.key === categoryKey) ? categoryKey! : ''
    sortBy.value = sorts.some(s => s.key === sortKey) ? sortKey! : ''
    return {
      total: filteredModules.value.length,
      modules: filteredModules.value.slice(0, 8).map(module => ({
        name: module.name,
        npm: module.npm,
        description: module.description.slice(0, 100),
        category: module.category,
        page: `/modules/${module.name}`
      }))
    }
  }
}))

function filterKey(param: string | { key: string | number }) {
  return typeof param === 'string' ? param : String(param?.key ?? '')
}

const { health } = useModuleHealth()
const { track } = useAnalytics()
const { openInCursor, openInClaudeCode, openInVSCode } = useIdeDeeplink()

// Health and the matched provider are merged only for visible rows so typing in search does not remap the full list.
const searchRegExp = computed(() => q.value ? searchTextRegExp(q.value) : undefined)
function withModuleHealth(module: Module) {
  const query = searchRegExp.value
  return {
    ...module,
    health: health.value[module.name] ?? module.health ?? null,
    // Shows why a module matched when only one of its providers did (e.g. "cloudinary" → @nuxt/image).
    matchedProvider: query && !moduleMatchesSearch(module, query) ? findModuleProvider(module, query) : undefined
  }
}

const cacheControl = useResponseHeader('Cache-Control')
const cdnCacheControl = useResponseHeader('CDN-Cache-Control')

const { data: page } = await useAsyncData('modules-landing', () => useContent('site').get('/modules'))
if (!page.value) {
  cacheControl.value = 'no-store, no-cache, must-revalidate'
  cdnCacheControl.value = 'no-store'
  throw createError({ statusCode: 404, statusMessage: 'Page not found', fatal: true })
}

const pageData = computed(() => page.value!.data)

const site = useSiteConfig()
const title = pageData.value.head?.title || pageData.value.title
const description = pageData.value.head?.description || pageData.value.description

// `?category=` is server-rendered (ISR entry per category), so each category is indexed as its own page.
const seo = computed(() => {
  const category = selectedCategory.value?.key as string | undefined
  if (!category) return { title, description }
  const count = modules.value.filter(m => category === 'Official' ? m.type === 'official' : m.category === category).length
  return moduleCategorySeo(category, count)
})

useSeoMeta({
  titleTemplate: '%s',
  title: () => seo.value.title,
  description: () => seo.value.description,
  ogTitle: () => seo.value.title,
  ogDescription: () => seo.value.description
})
useCanonical('/raw/modules.md')
// useCanonical() drops the query: a category page is its own canonical URL (the last canonical link wins).
useHead({
  link: () => selectedCategory.value
    ? [{ rel: 'canonical', href: withQuery(joinURL(site.url, '/modules'), { category: selectedCategory.value.key }) }]
    : []
})

if (import.meta.server) {
  defineOgImage('Modules.takumi', {}, {
    // The card is the same for every request, so render it once and reuse it
    cacheMaxAgeSeconds: 60 * 60 * 24 * 7
  })
}

await fetchList()

const lastSelectedIndex = ref<number | null>(null)

// O(1) membership lookup so re-rendering the grid on every add/remove doesn't
// re-scan the whole selection for each card (was `modulesToAdd.some(...)`).
const addedModuleNames = computed(() => new Set(modulesToAdd.value.map(m => m.name)))

function toggleModuleSelection(module: Module) {
  const idx = modulesToAdd.value.findIndex(m => m.name === module.name)
  if (idx === -1) {
    modulesToAdd.value.push(module)
  } else {
    modulesToAdd.value.splice(idx, 1)
  }
}

function selectModuleRange(module: Module) {
  const currentIndex = displayedModules.value.findIndex(m => m.name === module.name)
  if (currentIndex === -1) return

  if (lastSelectedIndex.value === null) {
    lastSelectedIndex.value = currentIndex
    toggleModuleSelection(module)
    return
  }

  const [start, end] = [lastSelectedIndex.value, currentIndex].sort((a, b) => a - b)
  modulesToAdd.value = displayedModules.value.slice(start, end + 1)
}

function handleModuleSelect(module: Module, event: MouseEvent) {
  if (event.shiftKey) {
    selectModuleRange(module)
    return
  }

  // metaKey = Cmd on macOS, ctrlKey = Ctrl on Windows/Linux
  toggleModuleSelection(module)
  lastSelectedIndex.value = displayedModules.value.findIndex(m => m.name === module.name)
}

defineShortcuts({
  '/': () => {
    input.value?.inputRef?.focus()
  },
  'escape': {
    usingInput: true,
    handler: () => {
      if (modulesToAdd.value.length) clearAllModules()
    }
  }
})

const ITEMS_PER_PAGE = 9
const INITIAL_VISIBLE = ITEMS_PER_PAGE * 2
const SCROLL_THRESHOLD = 450
const visibleCount = ref(INITIAL_VISIBLE)
const isLoading = ref(false)
let loadMoreTimer: ReturnType<typeof setTimeout> | null = null

const displayedModules = computed(() =>
  filteredModules.value.slice(0, visibleCount.value).map(withModuleHealth)
)

const { y: scrollY } = useWindowScroll()
const { copy } = useClipboard()

const clearLoadMoreTimer = () => {
  if (loadMoreTimer === null) return
  clearTimeout(loadMoreTimer)
  loadMoreTimer = null
}

const loadMoreModules = () => {
  if (isLoading.value) return
  if (visibleCount.value >= filteredModules.value.length) return

  isLoading.value = true
  clearLoadMoreTimer()

  loadMoreTimer = setTimeout(() => {
    loadMoreTimer = null
    visibleCount.value += ITEMS_PER_PAGE
    isLoading.value = false
  }, 300)
}

const debouncedLoadMore = useDebounceFn(loadMoreModules, 50)

watch(scrollY, (y) => {
  if (window.innerHeight + y >= document.documentElement.scrollHeight - SCROLL_THRESHOLD) {
    debouncedLoadMore()
  }
})

watch(
  () => [
    q.value,
    selectedCategory.value?.key,
    selectedSort.value?.key,
    selectedOrder.value?.key
  ],
  () => {
    clearLoadMoreTimer()
    isLoading.value = false
    lastSelectedIndex.value = null
    visibleCount.value = INITIAL_VISIBLE
  }
)

const copyAllInstallCommands = () => {
  const moduleNames = modulesToAdd.value.map(module => module.name)
  const command = buildModuleInstallCommand(moduleNames)
  track('Modules Bulk Install Copied', { count: modulesToAdd.value.length, modules: moduleNames.join(' ') })
  copy(command, {
    title: 'Install command copied to clipboard:',
    description: `Ready to install ${modulesToAdd.value.length} module${modulesToAdd.value.length > 1 ? 's' : ''} at once`
  })
}

const copyAgentPrompt = () => {
  const prompt = buildBulkModuleAgentPrompt(modulesToAdd.value)
  const moduleNames = modulesToAdd.value.map(m => m.name).join(' ')
  track('Modules Agent Prompt Copied', { count: modulesToAdd.value.length, modules: moduleNames })
  copy(prompt, {
    title: 'Agent prompt copied to clipboard!',
    description: `Prompt ready for ${modulesToAdd.value.length} module${modulesToAdd.value.length > 1 ? 's' : ''}`,
    icon: 'i-custom-ai'
  })
}

function openBulkPromptInCursor() {
  track('Modules Agent Prompt Opened', { count: modulesToAdd.value.length, ide: 'cursor' })
  openInCursor(buildBulkModuleAgentPrompt(modulesToAdd.value))
}

function openBulkPromptInClaudeCode() {
  track('Modules Agent Prompt Opened', { count: modulesToAdd.value.length, ide: 'claude' })
  openInClaudeCode(buildBulkModuleAgentPrompt(modulesToAdd.value))
}

function openBulkPromptInVSCode() {
  track('Modules Agent Prompt Opened', { count: modulesToAdd.value.length, ide: 'vscode' })
  openInVSCode(buildBulkModuleAgentPrompt(modulesToAdd.value))
}

const agentPromptItems = computed<DropdownMenuItem[]>(() => [
  {
    label: 'Copy agent prompt',
    icon: 'i-custom-ai',
    onSelect: copyAgentPrompt
  },
  {
    label: 'Open in Cursor',
    icon: 'i-simple-icons-cursor',
    onSelect: openBulkPromptInCursor
  },
  {
    label: 'Open in Claude Code',
    icon: 'i-simple-icons-anthropic',
    onSelect: openBulkPromptInClaudeCode
  },
  {
    label: 'Open in VS Code',
    icon: 'i-simple-icons-visualstudiocode',
    onSelect: openBulkPromptInVSCode
  }
])

const clearAllModules = () => {
  modulesToAdd.value = []
  lastSelectedIndex.value = null
}
</script>

<template>
  <div ref="el">
    <ClientOnly>
      <LazyModulesMarquee :modules="modules" />
    </ClientOnly>

    <UPageHero
      class="z-20 relative pt-24"
      :ui="{
        title: 'text-4xl sm:text-7xl text-balance max-w-4xl mx-auto',
        links: 'max-w-6xl mx-auto'
      }"
    >
      <template #title>
        Build faster with <span class="text-primary">{{ modules.length }}+</span> Nuxt Modules
      </template>

      <template #description>
        Discover our list of modules to supercharge your Nuxt project. Created and maintained by more than {{ stats.contributors.toString() }} people from the Nuxt team and community.
      </template>

      <template #links>
        <div class="flex flex-col w-full max-w-2xl mx-auto gap-3">
          <div class="flex flex-col sm:flex-row w-full gap-2 relative">
            <UInput
              ref="input"
              v-model="q"
              name="q"
              icon="i-lucide-search"
              placeholder="Search a module..."
              aria-label="Search a module"
              class="w-full"
              size="lg"
              autofocus
              autocomplete="off"
              variant="subtle"
            >
              <template #trailing>
                <UButton
                  v-if="q"
                  color="neutral"
                  variant="link"
                  size="lg"
                  icon="i-lucide-x"
                  aria-label="Clear search"
                  @click="q = ''"
                />
                <UKbd v-else value="/" class="hidden sm:flex" />
              </template>
            </UInput>

            <div class="hidden sm:flex gap-2 sm:w-auto">
              <USelectMenu
                :model-value="selectedSort"
                :items="sorts"
                size="lg"
                color="neutral"
                class="w-auto"
                variant="outline"
                :aria-label="selectedSort ? `Sort modules by: ${selectedSort.label}` : 'Sort modules by'"
                @update:model-value="sortBy = filterKey($event)"
              />

              <UButton
                :icon="selectedOrder.icon"
                size="lg"
                color="neutral"
                variant="outline"
                @click="orderBy = selectedOrder.key === 'desc' ? 'asc' : 'desc'"
              >
                <span class="sr-only">Change sort order, currently {{ selectedOrder.label }}</span>
              </UButton>
            </div>
          </div>

          <div class="flex sm:hidden gap-2">
            <USelectMenu
              :model-value="selectedCategory"
              :items="categories"
              size="lg"
              color="neutral"
              variant="outline"
              class="flex-1"
              :ui="{ content: 'min-w-fit' }"
              placeholder="Select category"
              :aria-label="selectedCategory ? `Filter by category: ${selectedCategory.label}` : 'Select category'"
              @update:model-value="category = filterKey($event)"
            />
            <UButton
              v-if="selectedCategory"
              icon="i-lucide-x"
              size="lg"
              color="neutral"
              variant="outline"
              aria-label="Clear category filter"
              @click="category = ''"
            />
            <USelectMenu
              :model-value="selectedSort"
              :items="sorts"
              size="lg"
              color="neutral"
              class="w-1/3"
              variant="outline"
              :aria-label="selectedSort ? `Sort modules by: ${selectedSort.label}` : 'Sort modules by'"
              @update:model-value="sortBy = filterKey($event)"
            />
            <UButton
              :icon="selectedOrder.icon"
              size="lg"
              color="neutral"
              variant="outline"
              :aria-label="`Change sort order, currently ${selectedOrder.label}`"
              @click="orderBy = selectedOrder.key === 'desc' ? 'asc' : 'desc'"
            />
          </div>
        </div>

        <div class="hidden sm:flex mt-6 flex-wrap gap-1.5 justify-center">
          <UButton
            v-for="categoryFilter in categories"
            :key="categoryFilter.key"
            v-bind="categoryFilter"
            color="neutral"
            variant="outline"
            active-color="primary"
            active-variant="subtle"
            size="sm"
          />
        </div>
      </template>
    </UPageHero>

    <UContainer>
      <UPage id="smooth" class="relative z-20">
        <UPageBody>
          <div class="flex justify-between mb-4 text-muted text-xs">
            <div class="flex items-center gap-2">
              <span class="flex items-center gap-1.5">
                <UKbd value="meta" size="sm" />+click to select · Shift+click for a range · Esc to clear
              </span>
            </div>
            <ULink to="/docs/guide/modules/getting-started" class="hidden md:flex items-center gap-1">
              Create your own module
              <UIcon name="i-lucide-arrow-right" class="size-4" />
            </ULink>
          </div>

          <UPageGrid v-if="filteredModules?.length" class="lg:grid-cols-2 xl:grid-cols-3">
            <ModuleItem
              v-for="module in displayedModules"
              :key="module.name"
              :module="module"
              :provider="module.matchedProvider"
              :is-added="addedModuleNames.has(module.name)"
              :sort-key="String(selectedSort.key)"
              selectable
              @add="modulesToAdd.push(module)"
              @remove="modulesToAdd = modulesToAdd.filter(m => m.name !== module.name)"
              @select="handleModuleSelect"
            />

            <template v-if="isLoading">
              <div v-for="n in ITEMS_PER_PAGE" :key="n" class="flex flex-col gap-4 p-4 rounded-lg border border-default">
                <div class="flex items-center gap-3">
                  <USkeleton class="h-8 w-8 rounded" />
                </div>
                <USkeleton class="h-4 w-3/4" />
                <USkeleton class="h-4 w-full" />
                <div class="flex gap-2">
                  <USkeleton class="h-6 w-16" />
                  <USkeleton class="h-6 w-16" />
                </div>
              </div>
            </template>
          </UPageGrid>

          <EmptyCard v-else :label="`There is no module found for ${q || selectedCategory?.label} yet. Become the first one to create it!`">
            <UButton
              label="Contribute on GitHub"
              color="neutral"
              to="https://github.com/nuxt/modules"
              target="_blank"
              size="md"
              @click="resetFilters"
            />
            <UButton to="/docs/guide/going-further/modules" color="neutral" size="md" label="How to create a module?" />
          </EmptyCard>
        </UPageBody>

        <AnimatePresence>
          <motion.div
            v-if="modulesToAdd.length"
            key="toolbar"
            class="fixed z-50 bottom-0 left-0 right-0"
            :initial="{ y: 100, opacity: 0 }"
            :animate="{ y: 0, opacity: 1 }"
            :exit="{ y: 100, opacity: 0 }"
            :transition="{ type: 'spring', stiffness: 400, damping: 30 }"
          >
            <div class="flex flex-col items-center mb-6">
              <div class="relative flex mb-0.5 p-1 rounded-full border border-default bg-default/90 backdrop-blur-lg">
                <UAvatarGroup size="3xs" :max="6">
                  <TransitionGroup name="avatar-pop">
                    <UTooltip
                      v-for="m in modulesToAdd"
                      :key="m.name"
                      :text="m.npm"
                      :content="{
                        side: 'top'
                      }"
                    >
                      <UAvatar
                        :src="moduleImage(m.icon)"
                        :icon="moduleIcon(m.category)"
                        :alt="m.name"
                        :ui="{ root: 'size-3.5 text-[6px]' }"
                        class="rounded-full bg-default ring-1 ring-default"
                      />
                    </UTooltip>
                  </TransitionGroup>
                </UAvatarGroup>
              </div>

              <div class="relative z-10 bg-default/80 backdrop-blur-lg rounded-full p-1 border border-default dark:shadow-[0_25px_50px_-12px_rgba(0,0,0,0.9)] shadow-[0_25px_50px_-12px_rgba(0,0,0,0.25)] flex items-center gap-4">
                <motion.div class="flex items-center gap-1">
                  <UTooltip text="Copy install command">
                    <Motion :press="{ scale: 0.99 }">
                      <UButton
                        color="primary"
                        variant="soft"
                        size="lg"
                        icon="i-lucide-download"
                        class="font-medium rounded-full"
                        @click="copyAllInstallCommands"
                      >
                        Install {{ modulesToAdd.length }} module{{ modulesToAdd.length > 1 ? 's' : '' }}
                      </UButton>
                    </Motion>
                  </UTooltip>

                  <Motion :press="{ scale: 0.99 }">
                    <UFieldGroup>
                      <UTooltip text="Copy agent prompt to install & configure">
                        <UButton
                          color="neutral"
                          variant="soft"
                          size="lg"
                          icon="i-custom-ai"
                          class="rounded-s-full"
                          aria-label="Copy agent prompt to install & configure"
                          @click="copyAgentPrompt"
                        />
                      </UTooltip>

                      <UDropdownMenu :items="agentPromptItems" :content="{ align: 'end' }">
                        <UButton
                          color="neutral"
                          variant="soft"
                          size="lg"
                          icon="i-lucide-chevron-down"
                          class="rounded-e-full"
                          aria-label="More agent prompt options"
                        />
                      </UDropdownMenu>
                    </UFieldGroup>
                  </Motion>

                  <UTooltip text="Clear selection">
                    <Motion :press="{ scale: 0.99 }">
                      <UButton
                        color="neutral"
                        variant="soft"
                        size="lg"
                        icon="i-lucide-x"
                        class="rounded-full"
                        aria-label="Clear selection"
                        @click="clearAllModules"
                      />
                    </Motion>
                  </UTooltip>
                </motion.div>
              </div>
            </div>
          </motion.div>
        </AnimatePresence>
      </UPage>
    </UContainer>
  </div>
</template>

<style scoped>
.avatar-pop-move {
  transition: transform 0.15s cubic-bezier(0.23, 1, 0.32, 1);
}

.avatar-pop-enter-active {
  transition: opacity 0.15s cubic-bezier(0.23, 1, 0.32, 1), scale 0.15s cubic-bezier(0.23, 1, 0.32, 1);
}

.avatar-pop-leave-active {
  position: absolute;
  transition: opacity 0.1s ease-in, scale 0.1s ease-in;
}

.avatar-pop-enter-from,
.avatar-pop-leave-to {
  opacity: 0;
  scale: 0.9;
}
</style>
