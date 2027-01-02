<script setup lang="ts">
const { footerLinks } = useFooterLinks()
const locale = useDocsLocale()
const motion = usePreferredReducedMotion()
const nuxtApp = useNuxtApp()
let flight: ReturnType<typeof import('~/utils/wallpaper-flight').createWallpaperFlight>
let hovering = false

// The footer is on every page, so the gallery code loads on the first hover or focus instead.
async function showParticles(event: Event) {
  if (motion.value === 'reduce') return
  hovering = true
  const anchor = event.currentTarget as HTMLElement
  const { createWallpaperFlight } = await import('~/utils/wallpaper-flight')
  if (hovering) flight ??= createWallpaperFlight(anchor)
}

function hideParticles() {
  hovering = false
  flight?.fade()
  flight = undefined
}

useRuntimeHook('page:view-transition:start', (transition) => {
  if (!transition.types?.has('wallpapers')) return
  flight?.fly(transition)
  flight = undefined
})

watch(motion, hideParticles)
onBeforeUnmount(hideParticles)

async function preloadSummit() {
  const { preloadFirstWallpaper } = await import('~/utils/wallpapers')
  preloadFirstWallpaper(nuxtApp)
}
</script>

<template>
  <USeparator class="h-px">
    <NuxtLink
      to="/wallpapers"
      prefetch-on="interaction"
      class="passage group relative isolate grid size-11 -m-3 place-items-center rounded-full outline-primary focus-visible:outline-2"
      aria-label="Nuxt wallpapers"
      @pointerenter.once="preloadSummit"
      @focus.once="preloadSummit"
      @pointerenter="showParticles"
      @pointerleave="hideParticles"
      @click="showParticles"
      @focus="showParticles"
      @blur="hideParticles"
    >
      <span class="ridge pointer-events-none absolute" />
      <UIcon name="i-simple-icons-nuxtdotjs" class="size-5 group-hover:text-primary group-focus-visible:text-primary motion-safe:transition-colors" />
      <span class="hint pointer-events-none absolute top-full text-xs text-muted">Wallpapers</span>
    </NuxtLink>
  </USeparator>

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
    </template>
  </UFooter>
</template>

<style scoped>
.ridge {
  width: min(22rem, 90vw);
  height: 6rem;
  z-index: -1;
  opacity: 0.55;
  mask-image: linear-gradient(to right, transparent, black 30%, black 70%, transparent);

  &::before {
    content: '';
    position: absolute;
    inset: 0;
    background: var(--ui-primary);
    mask: url('/assets/wallpapers/ridge.webp') center / 100% 100% luminance;
  }
}

.hint { opacity: 0; }

.passage:is(:hover, :focus-visible) {
  .ridge { opacity: 1; }
  .hint { opacity: 1; pointer-events: auto; }
}

@media (prefers-reduced-motion: no-preference) {
  .ridge, .hint {
    transition: opacity 450ms, transform 850ms var(--ease-snappy), filter 400ms;
  }

  .passage:where(:not(:hover, :focus-visible)) {
    .ridge { transform: scale(0.45, 0.28); }
    .hint { transform: translateY(-6px); filter: blur(5px); }
  }
}

@media (hover: none) {
  .passage .ridge { transform: scale(0.7); opacity: 1; }
}
</style>
