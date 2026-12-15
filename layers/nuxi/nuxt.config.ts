import type { EveNuxtModuleOptions } from 'eve/nuxt'

declare module '@nuxt/schema' {
  interface NuxtConfig {
    // `nuxt dev --ui-only` omits `eve/nuxt` from `modules`, so keep the config key typed in both modes.
    eve?: false | Partial<EveNuxtModuleOptions>
  }
}

export default defineNuxtConfig({
  modules: [
    '@comark/vue'
  ],

  $meta: {
    name: 'nuxi'
  },

  eve: {
    eveRoot: './layers/nuxi'
  }
})
