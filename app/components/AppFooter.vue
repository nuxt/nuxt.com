<script setup lang="ts">
const { footerLinks } = useFooterLinks()
const locale = useDocsLocale()

const { enabled: aiEnabled } = useAiFeatures()
const { track } = useAnalytics()
// The cached page renders the switch on and the `ai-off:` classes show it off until the footer hydrates (on visible),
// then it follows the cookie: hydration matches and the switch never flips while in view.
const mounted = useMounted()
const aiSwitch = computed({
  get: () => !mounted.value || aiEnabled.value,
  set: (value: boolean) => {
    aiEnabled.value = value
    track('AI Features Toggled', { source: 'footer', enabled: value })
  }
})
</script>

<template>
  <USeparator icon="i-simple-icons-nuxtdotjs" class="h-px" />

  <UFooter :lang="locale ? 'en' : undefined" :ui="{ top: 'border-b border-default' }">
    <template #top>
      <UContainer>
        <UFooterColumns :columns="footerLinks">
          <template #right>
            <NewsletterForm />
          </template>
        </UFooterColumns>
      </UContainer>
    </template>

    <template #left>
      <p class="text-muted text-sm">
        Copyright © 2016-{{ new Date().getFullYear() }} Nuxt - <NuxtLink class="hover:underline rounded-xs outline-primary/25 focus-visible:outline-3" to="https://go.nuxt.com/license" target="_blank">
          MIT License
        </NuxtLink>
      </p>
    </template>

    <template #right>
      <div class="flex flex-col-reverse items-center gap-4 lg:flex-row lg:gap-3">
        <UTooltip text="Nuxi, AI page actions and agent prompts">
          <div class="flex items-center gap-2.5">
            <label for="ai-features" class="text-sm text-muted hover:text-default transition-colors cursor-pointer select-none">
              AI features
            </label>
            <USwitch
              id="ai-features"
              v-model="aiSwitch"
              color="neutral"
              size="xs"
              :ui="{
                base: 'data-[state=unchecked]:bg-(--ui-border-accented) ai-off:data-[state=checked]:bg-(--ui-border-accented)',
                thumb: 'ai-off:data-[state=checked]:translate-x-0'
              }"
            />
          </div>
        </UTooltip>

        <USeparator orientation="vertical" class="hidden lg:flex h-4" />

        <div class="flex items-center gap-x-1.5">
          <UButton
            color="neutral"
            variant="ghost"
            to="https://go.nuxt.com/x"
            target="_blank"
            icon="i-simple-icons-x"
          >
            <span class="sr-only">Nuxt on X</span>
          </UButton>
          <UButton
            color="neutral"
            variant="ghost"
            to="https://go.nuxt.com/bluesky"
            target="_blank"
            icon="i-simple-icons-bluesky"
          >
            <span class="sr-only">Nuxt on BlueSky</span>
          </UButton>
          <UButton
            color="neutral"
            variant="ghost"
            to="https://go.nuxt.com/linkedin"
            target="_blank"
            icon="i-simple-icons-linkedin"
          >
            <span class="sr-only">Nuxt on LinkedIn</span>
          </UButton>
          <UButton
            color="neutral"
            variant="ghost"
            to="https://go.nuxt.com/discord"
            target="_blank"
            icon="i-simple-icons-discord"
          >
            <span class="sr-only">Nuxt on Discord</span>
          </UButton>
          <UButton
            color="neutral"
            variant="ghost"
            to="https://go.nuxt.com/github"
            target="_blank"
            icon="i-simple-icons-github"
          >
            <span class="sr-only">Nuxt on GitHub</span>
          </UButton>
        </div>
      </div>
    </template>
  </UFooter>
</template>
