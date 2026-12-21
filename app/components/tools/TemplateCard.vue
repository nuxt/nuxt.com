<script setup lang="ts">
import type { PackageManager } from '#shared/types'

defineOptions({ inheritAttrs: false })

const props = defineProps<{
  name: string
  slug: string
  description?: string
  repo?: string
  source?: string
  template?: string
  kind?: 'starter'
  demo?: string
  badge?: string
  purchase?: string
}>()

const { copy } = useClipboard()
const { track } = useAnalytics()

const preferred = useCookie<PackageManager>('nuxt-package-manager', { default: () => 'pnpm', readonly: true })
const packageManager = computed<PackageManager>(() => PACKAGE_MANAGERS.includes(preferred.value) ? preferred.value : 'pnpm')

const initCommand = computed(() => buildCreateCommand(props, packageManager.value))

function copyInit() {
  if (!initCommand.value) return
  track('Template Init Copied', { template: props.slug, source: 'nuxt-agent' })
  copy(initCommand.value, { title: 'Command copied to clipboard:', description: initCommand.value })
}
</script>

<template>
  <div class="@container flex flex-col rounded-lg border border-default bg-elevated/50 overflow-hidden outline-primary/25 has-[>a:focus-visible]:outline-3">
    <NuxtLink :to="`/templates`" class="block hover:bg-elevated focus-visible:bg-elevated transition-colors overflow-hidden focus:outline-none">
      <NuxtImg
        :src="`/assets/templates/${slug}.webp`"
        :alt="name"
        class="w-full aspect-2/1 object-cover object-top"
        width="384"
        height="192"
        format="webp"
        loading="lazy"
      />
    </NuxtLink>

    <div class="px-3 py-2">
      <div class="flex items-center gap-2">
        <span class="text-sm font-semibold text-highlighted truncate">{{ name }}</span>
        <UBadge
          v-if="badge === 'Premium'"
          label="Premium"
          color="info"
          variant="subtle"
          size="sm"
          class="rounded-full"
        />
        <UBadge
          v-else-if="badge === 'Freemium'"
          label="Freemium"
          color="success"
          variant="subtle"
          size="sm"
          class="rounded-full"
        />
      </div>
      <p v-if="description" class="text-xs text-muted line-clamp-2 mt-0.5">
        {{ description }}
      </p>
    </div>

    <div class="flex items-center gap-1.5 px-3 py-1.5 border-t border-default">
      <div class="flex items-center gap-1 @xs:gap-2.5 flex-1">
        <NuxtLink v-if="demo" :to="demo" target="_blank" aria-label="Open demo" class="flex items-center gap-1 rounded-xs text-muted hover:text-default transition-colors outline-primary/25 focus-visible:outline-3">
          <UIcon name="i-lucide-laptop" class="size-3.5" />
          <span class="hidden @xs:inline text-[11px]">Demo</span>
        </NuxtLink>
        <NuxtLink v-if="repo" :to="`https://github.com/${repo}`" target="_blank" aria-label="Open on GitHub" class="flex items-center gap-1 rounded-xs text-muted hover:text-default transition-colors outline-primary/25 focus-visible:outline-3">
          <UIcon name="i-simple-icons-github" class="size-3.5" />
          <span class="hidden @xs:inline text-[11px]">GitHub</span>
        </NuxtLink>
        <NuxtLink v-if="purchase" :to="purchase" target="_blank" aria-label="Purchase" class="flex items-center gap-1 rounded-xs text-muted hover:text-default transition-colors outline-primary/25 focus-visible:outline-3">
          <UIcon name="i-lucide-credit-card" class="size-3.5" />
          <span class="hidden @xs:inline text-[11px]">Purchase</span>
        </NuxtLink>
      </div>

      <UButton
        v-if="initCommand"
        icon="i-lucide-terminal"
        label="Init"
        size="xs"
        color="primary"
        variant="soft"
        @click.stop="copyInit"
      />
    </div>
  </div>
</template>
