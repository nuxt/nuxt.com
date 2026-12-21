import { existsSync } from 'node:fs'
import { defineConfig } from 'vitest/config'

if (existsSync('.env')) {
  process.loadEnvFile()
}

// Kept out of `vitest.config.ts` so `pnpm test` never needs a dev server or an AI Gateway key
export default defineConfig({
  test: {
    name: 'eval',
    include: ['test/**/*.eval.ts'],
    testTimeout: 120_000
  }
})
