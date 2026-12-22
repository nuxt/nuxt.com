import { fileURLToPath } from 'node:url'
import { defineConfig, defaultExclude } from 'vitest/config'
import { defineVitestProject } from '@nuxt/test-utils/config'

export default defineConfig({
  test: {
    projects: [
      {
        define: { 'import.meta.content.anchorLinks': '[]' },
        // Stub server utils imports
        resolve: {
          alias: {
            '#content/highlight': fileURLToPath(new URL('./test/utils/content-runtime.ts', import.meta.url)),
            '#content/storage': fileURLToPath(new URL('./test/utils/content-runtime.ts', import.meta.url)),
            '#shared': fileURLToPath(new URL('./shared', import.meta.url)),
            '#server': fileURLToPath(new URL('./server', import.meta.url))
          }
        },
        test: {
          name: 'unit',
          server: { deps: { inline: ['@nuxt/content'] } },
          exclude: [
            ...defaultExclude,
            '.data/**',
            'test/browser/**',
            'test/nuxt/**'
          ]
        }
      },
      await defineVitestProject({
        test: {
          name: 'nuxt',
          environment: 'nuxt',
          // Nuxt environment setup (beforeAll) can exceed the 10s default on CI
          hookTimeout: 60_000,
          include: ['test/nuxt/**.spec.ts'],
          setupFiles: ['./test/nuxt/setup.ts'],
          env: {
            // Skip spawning `eve dev` during @nuxt/test-utils setup (30s+ on CI).
            EVE_BASE_URL: 'http://127.0.0.1:1'
          },
          environmentOptions: {
            nuxt: {
              overrides: {
                // Skip the production snapshot build during test discovery.
                dev: true,
                content: { watch: false },
                ogImage: { enabled: false },
                experimental: { viteEnvironmentApi: false, appManifest: false }
              }
            }
          }
        }
      })
    ]
  }
})
