import { beforeEach, describe, expect, it, vi } from 'vitest'

const store = vi.hoisted(() => new Map<string, any>())
vi.mock('hub:kv', () => ({
  kv: {
    get: async (key: string) => store.get(key) ?? null,
    set: async (key: string, value: unknown) => void store.set(key, value)
  }
}))

const fetchMock = vi.hoisted(() => vi.fn())
vi.mock('ofetch', () => ({ $fetch: fetchMock }))

const { npm } = await import('../../server/utils/npm')

const DAY = 24 * 60 * 60 * 1000

function npmApi(allowed: number, downloads: number) {
  const requested: string[] = []
  fetchMock.mockReset().mockImplementation(async (url: string) => {
    if (requested.length === allowed) throw Object.assign(new Error('Too Many Requests'), { status: 429 })
    const names = url.split('/last-month/')[1]!
    requested.push(names)
    return names.includes(',') ? Object.fromEntries(names.split(',').map(name => [name, { downloads }])) : { downloads }
  })
  return requested
}

describe('fetchBulkPackageStats', () => {
  beforeEach(() => {
    store.clear()
    vi.spyOn(console, 'warn').mockImplementation(() => {})
    vi.spyOn(console, 'error').mockImplementation(() => {})
  })

  it('stops at the first refusal and continues from there on the next call', async () => {
    const packages = ['one', 'two', '@a/a', '@b/b', '@c/c']

    npmApi(2, 5)
    expect(await npm.fetchBulkPackageStats(packages)).toEqual({ 'one': { downloads: 5 }, 'two': { downloads: 5 }, '@a/a': { downloads: 5 } })
    expect(fetchMock).toHaveBeenCalledTimes(3)

    const requested = npmApi(2, 5)
    expect(Object.keys(await npm.fetchBulkPackageStats(packages))).toHaveLength(5)
    expect(requested).toEqual(['@b/b', '@c/c'])
  })

  it('keeps the last known counts while refreshes are refused', async () => {
    npmApi(1, 5)
    await npm.fetchBulkPackageStats(['@a/a'])

    vi.useFakeTimers({ now: Date.now() + 2 * DAY, toFake: ['Date'] })
    npmApi(0, 9)
    expect(await npm.fetchBulkPackageStats(['@a/a'])).toEqual({ '@a/a': { downloads: 5 } })
    npmApi(1, 9)
    expect(await npm.fetchBulkPackageStats(['@a/a'])).toEqual({ '@a/a': { downloads: 9 } })
    vi.useRealTimers()
  })

  it('uses counts stored by fetchPackageStats until they are refreshed', async () => {
    npmApi(1, 5)
    await npm.fetchPackageStats('@a/a')

    npmApi(0, 9)
    expect(await npm.fetchBulkPackageStats(['@a/a'])).toEqual({ '@a/a': { downloads: 5 } })
  })

  it('reads the count of a single unscoped package', async () => {
    npmApi(1, 7)
    expect(await npm.fetchBulkPackageStats(['one'])).toEqual({ one: { downloads: 7 } })
  })

  it('carries on after a package that fails for another reason', async () => {
    fetchMock.mockReset().mockRejectedValueOnce(Object.assign(new Error('Not Found'), { status: 404 })).mockResolvedValueOnce({ downloads: 3 })
    expect(await npm.fetchBulkPackageStats(['@a/gone', '@b/b'])).toEqual({ '@a/gone': { downloads: 0 }, '@b/b': { downloads: 3 } })
  })

  it('leaves a count unknown when npm is unavailable', async () => {
    fetchMock.mockReset().mockRejectedValueOnce(Object.assign(new Error('Service Unavailable'), { status: 503 })).mockResolvedValueOnce({ downloads: 3 })
    expect(await npm.fetchBulkPackageStats(['@a/a', '@b/b'])).toEqual({ '@b/b': { downloads: 3 } })
  })
})
