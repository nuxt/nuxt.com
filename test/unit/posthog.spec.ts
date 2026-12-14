import { afterEach, describe, expect, it, vi } from 'vitest'

const register = vi.fn()
vi.mock('posthog-node', () => ({ PostHog: class { register = register } }))
vi.stubGlobal('useRuntimeConfig', () => ({ posthog: { key: 'phc_test', host: 'https://eu.i.posthog.com' } }))

afterEach(() => {
  vi.unstubAllEnvs()
  vi.resetModules()
  register.mockClear()
})

async function freshClient() {
  const { usePostHog } = await import('../../server/utils/posthog')
  return usePostHog()
}

describe('usePostHog', () => {
  it('tags every event with the Vercel environment', async () => {
    vi.stubEnv('VERCEL_ENV', 'preview')
    await freshClient()
    expect(register).toHaveBeenCalledWith({ environment: 'preview' })
  })

  it('tags events outside Vercel as development', async () => {
    vi.stubEnv('VERCEL_ENV', undefined)
    await freshClient()
    expect(register).toHaveBeenCalledWith({ environment: 'development' })
  })
})
