<script setup lang="ts">
defineOptions({ inheritAttrs: false })

const props = defineProps<{
  url: string
  repo?: string
  title?: string
  file?: string
  dir?: string
  nuxt?: 4 | 5
  preview?: string
}>()

const parsedUrl = computed(() => {
  try {
    const parsed = new URL(props.url)
    return ['http:', 'https:'].includes(parsed.protocol) ? parsed : null
  } catch {
    return null
  }
})

const safeUrl = computed(() => parsedUrl.value?.href ?? '#')

const isStackBlitz = computed(() => {
  const host = parsedUrl.value?.hostname
  return host === 'stackblitz.com' || !!host?.endsWith('.stackblitz.com')
})

const displayTitle = computed(() => {
  if (props.title) return props.title
  if (props.repo) {
    try {
      const parsed = new URL(props.repo)
      const [owner, name] = parsed.pathname.split('/').filter(Boolean)
      if (owner && name) return `${owner}/${name}`
    } catch {
      return props.repo
    }
  }
  return 'Nuxt Playground'
})

const subtitle = computed(() => {
  if (isStackBlitz.value) {
    return `${props.file || 'app.vue'}${props.dir ? ` · ${props.dir}` : ''}`
  }

  return [
    props.file,
    props.preview && props.preview !== '/' ? props.preview : undefined,
    props.nuxt === 5 ? 'Nuxt 5' : undefined,
    'play.nuxt.com'
  ].filter(Boolean).join(' · ')
})
</script>

<template>
  <div class="flex items-center gap-3 rounded-lg border border-default bg-elevated/50 p-3">
    <div class="flex items-center justify-center size-10 rounded-md bg-elevated shrink-0">
      <UIcon
        :name="isStackBlitz ? 'i-simple-icons-stackblitz' : 'i-custom-nuxt'"
        class="size-5"
        :class="isStackBlitz ? 'text-[#1389FD]' : 'text-primary'"
      />
    </div>
    <div class="min-w-0 flex-1">
      <span class="text-sm font-semibold text-highlighted truncate block">{{ displayTitle }}</span>
      <span class="text-[11px] text-muted truncate block">{{ subtitle }}</span>
    </div>
    <UButton
      icon="i-lucide-external-link"
      label="Open"
      size="xs"
      color="primary"
      variant="soft"
      :to="safeUrl"
      target="_blank"
      rel="noopener noreferrer"
    />
  </div>
</template>
