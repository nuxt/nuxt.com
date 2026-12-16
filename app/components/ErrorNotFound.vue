<script setup lang="ts">
import { createLoadingShader, type LoadingShader } from '~/utils/loading-shader'

const canvas = ref<HTMLCanvasElement>()
const clearing = ref<HTMLElement>()
const numeral = ref<HTMLElement>()
const ready = ref(false)
const { open } = useContentSearch()

let shader: LoadingShader | undefined
const onVisibilityChange = () => shader?.setPaused(document.hidden)

onMounted(() => {
  if (!window.WebGL2RenderingContext) return
  shader = createLoadingShader(canvas.value!, clearing.value!, numeral.value!)
  shader.onFirstFrame = () => {
    ready.value = true
  }
  // Without WebGL2 or on a software renderer, the page shows without the range.
  shader.ready.catch(() => {})
  document.addEventListener('visibilitychange', onVisibilityChange)
})

onBeforeUnmount(() => {
  document.removeEventListener('visibilitychange', onVisibilityChange)
  shader?.dispose()
})
</script>

<template>
  <section class="relative isolate flex min-h-[calc(100dvh-var(--ui-header-height))] items-center justify-center overflow-hidden px-6">
    <!-- Never narrower than 6:5, so phones crop the sides of the range instead of shrinking it. -->
    <canvas
      ref="canvas"
      aria-hidden="true"
      class="pointer-events-none absolute top-0 left-1/2 -z-10 h-full min-w-full aspect-[6/5] -translate-x-1/2 transition-opacity duration-400"
      :class="ready ? 'opacity-100' : 'opacity-0'"
    />

    <div class="relative flex flex-col items-center text-center">
      <!-- The shader sizes its clearing from this element's height (about 1.2× as wide). A fixed height, so wrapped copy on phones doesn't grow it. -->
      <span ref="clearing" aria-hidden="true" class="pointer-events-none absolute top-1/2 left-1/2 h-40 w-px -translate-1/2 sm:h-52" />
      <span ref="numeral" aria-hidden="true" class="block cursor-default font-heading text-[min(22vw,112px)] leading-[0.8] font-semibold tabular-nums tracking-tight text-primary">404</span>

      <h1 class="mt-10 text-3xl text-highlighted text-balance">
        Page not found
      </h1>
      <p class="mt-3 max-w-md text-muted text-pretty">
        This page doesn’t exist or was moved. Head back home, or search the docs for what you were looking for.
      </p>

      <div class="mt-8 flex flex-wrap items-center justify-center gap-3">
        <UButton to="/" size="lg" label="Back home" trailing-icon="i-lucide-arrow-right" />
        <UButton size="lg" color="neutral" variant="ghost" label="Search the docs" @click="open = true">
          <template #trailing>
            <UKbd value="meta" />
            <UKbd value="K" />
          </template>
        </UButton>
      </div>
    </div>
  </section>
</template>
