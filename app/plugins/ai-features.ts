/** Sets `<html data-ai="off">` for visitors who turned AI features off, on every page including the error page. */
export default defineNuxtPlugin(() => {
  const { enabled } = useAiFeatures()

  useHead({
    htmlAttrs: {
      'data-ai': computed(() => enabled.value ? undefined : 'off')
    },
    // Runs before first paint, so cached pages never flash AI elements the visitor turned off.
    script: [{
      key: 'ai-features',
      tagPosition: 'head',
      innerHTML: `if(/(?:^|;\\s*)${AI_FEATURES_COOKIE}=off(?:;|$)/.test(document.cookie))document.documentElement.dataset.ai='off'`
    }]
  })
})
