/** Cookie holding `off` when the visitor turned AI features off. Also read by the head script in `app.vue`. */
export const AI_FEATURES_COOKIE = 'nuxt-ai'

/** Whether the visitor wants AI features (Nuxi, AI page actions, agent prompts) shown on the site. */
export function useAiFeatures() {
  const cookie = useCookie<'off' | null>(AI_FEATURES_COOKIE, {
    default: () => null,
    maxAge: 60 * 60 * 24 * 365,
    sameSite: 'lax'
  })

  // Always on during SSR: ISR caches one page for every visitor, so the cookie must not shape the HTML.
  // Server-rendered AI elements hide with the `ai-off:` variant instead.
  const enabled = computed({
    get: () => import.meta.server || cookie.value !== 'off',
    set: (value: boolean) => {
      cookie.value = value ? null : 'off'
    }
  })

  return { enabled }
}
