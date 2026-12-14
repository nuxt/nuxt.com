<script setup lang="ts">
const root = ref<HTMLElement>()
const visible = useElementVisibility(root, { threshold: 0.4 })
</script>

<template>
  <div ref="root" class="flex max-w-[460px] flex-col justify-center gap-5 text-sm/6 lg:min-h-[180px]" :class="{ playing: visible }">
    <p class="question self-end rounded-2xl rounded-br-md bg-inverted/5 px-4 py-2 text-highlighted">
      Will the browser fetch the products again?
    </p>
    <div class="grid grid-cols-[auto_1fr] items-center gap-x-3 gap-y-2.5">
      <UIcon name="i-custom-nuxt" class="size-5 text-primary" />
      <span class="call flex items-center gap-2 font-mono text-[11px] text-muted">
        get-documentation-page
        <span class="grid size-3.5">
          <UIcon name="i-lucide-loader-circle" class="loading size-3.5 opacity-0 [grid-area:1/1]" />
          <UIcon name="i-lucide-check" class="done size-3.5 text-primary [grid-area:1/1]" />
        </span>
      </span>
      <p class="answer col-start-2 max-w-[38ch] text-default">
        No. With <code class="font-mono text-[13px] text-highlighted">useFetch</code>, Nuxt sends the products with the page. Vue reuses that data when it takes over in the browser.
      </p>
    </div>
  </div>
</template>

<style scoped>
@media (prefers-reduced-motion: no-preference) {
  .playing .question { animation: reveal 0.4s ease backwards; }
  .playing .call { animation: reveal 0.4s 0.45s ease backwards; }
  .playing .loading { animation: lookup 0.9s 0.45s linear; }
  .playing .done { animation: reveal 0.25s 1.35s ease backwards; }
  .playing .answer { animation: reveal 0.45s 1.5s ease backwards; }

  @keyframes lookup {
    from { opacity: 1; }
    to { opacity: 1; transform: rotate(360deg); }
  }
  @keyframes reveal {
    from { opacity: 0; transform: translateY(5px); }
  }
}
</style>
