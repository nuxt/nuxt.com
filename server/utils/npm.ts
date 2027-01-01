import { $fetch } from 'ofetch'
import type { NpmDownloadStats, NpmPeriod } from '../types/npm'
import type { Packument, PackumentVersion } from '@npm/types'
import { kv } from 'hub:kv'

interface NpmBulkDownloadStats {
  [packageName: string]: NpmDownloadStats
}

interface StoredDownloadStats extends NpmDownloadStats {
  fetchedAt?: number
}

const maxRetries = 5
const initialDelay = 1000 // 1 second
const maxDelay = 30000 // 30 seconds
const backoffMultiplier = 2

const REFRESH_AFTER = 24 * 60 * 60 * 1000 // 1 day
const DOWNLOADS_TTL = 60 * 60 * 24 * 30 // 30 days

async function npmFetch<T>(url: string, retries = maxRetries): Promise<T | null> {
  let lastError: any

  for (let attempt = 0; attempt <= retries; attempt++) {
    try {
      // `ofetch` retries once by default.
      return await $fetch<T>(url, { headers, retry: retries === 0 ? 0 : undefined }) as T
    } catch (err: any) {
      lastError = err

      console.log(err, err?.status, err?.statusCode)

      // Check if it's a rate limit error (429) or server error (5xx)
      const isRateLimited = err?.status === 429 || err?.statusCode === 429
      const isServerError = err?.status >= 500 || err?.statusCode >= 500

      const isNotFound = err?.status === 404 || err?.statusCode === 404
      if (isNotFound) {
        console.warn(`Package not found: ${url}`)
        return null
      }

      if (!isRateLimited && !isServerError) {
        throw err
      }

      if (attempt < retries) {
        const delay = Math.min(initialDelay * Math.pow(backoffMultiplier, attempt), maxDelay)
        console.warn(`Rate limited or server error for ${url}. Retrying in ${delay}ms (attempt ${attempt + 1}/${retries})`)
        await new Promise(resolve => setTimeout(resolve, delay))
      }
    }
  }

  const wasRateLimited = lastError?.status === 429 || lastError?.statusCode === 429
  console[wasRateLimited ? 'warn' : 'error'](`Failed to fetch ${url} after ${retries} retries: ${lastError}`)

  return null
}

export const npm = {
  async fetchPackage(name: string): Promise<Packument | null> {
    return await npmFetch<Packument>(`https://registry.npmjs.org/${name}`)
  },
  async fetchPackageVersion(name: string, version: string): Promise<PackumentVersion | null> {
    return await npmFetch<PackumentVersion>(`https://registry.npmjs.org/${name}/${version}`)
  },
  async fetchPackageStats(name: string, period: NpmPeriod = 'last-month'): Promise<NpmDownloadStats> {
    const key = `npm-stats:${name}:${period}`
    const cached = await kv.get<StoredDownloadStats>(key)
    if (cached && Date.now() - (cached.fetchedAt ?? 0) <= REFRESH_AFTER) {
      return cached
    }
    // Not retried when there is an older count to return: the retries take longer than a cached handler may run.
    const result = await npmFetch<NpmDownloadStats>(`https://api.npmjs.org/downloads/point/${period}/${name}`, cached ? 0 : maxRetries).catch((err) => {
      if (!cached) throw err
      return null
    })
    if (result) {
      await kv.set(key, { ...result, fetchedAt: Date.now() }, { ttl: DOWNLOADS_TTL })
      return result satisfies NpmDownloadStats
    }
    return cached ?? { downloads: 0 } satisfies NpmDownloadStats
  },
  /**
   * Downloads of many packages. npm allows about 40 requests a minute and has no bulk query for scoped packages,
   * so this stops at the first refusal and later calls continue from there. A package is missing from the result
   * until its count is known.
   */
  async fetchBulkPackageStats(packages: string[], period: NpmPeriod = 'last-month'): Promise<NpmBulkDownloadStats> {
    const key = (name: string) => `npm-stats:${name}:${period}`
    const known = new Map<string, StoredDownloadStats>()
    await Promise.all(packages.map(async (name) => {
      const stored = await kv.get<StoredDownloadStats>(key(name))
      if (stored) known.set(name, stored)
    }))

    const fetchedAt = (name: string) => known.get(name)?.fetchedAt ?? 0
    const outdated = [...new Set(packages)]
      .filter(name => Date.now() - fetchedAt(name) > REFRESH_AFTER)
      .sort((a, b) => fetchedAt(a) - fetchedAt(b))
    const unscoped = outdated.filter(name => !name.startsWith('@'))
    const batches: string[][] = []
    // https://github.com/npm/registry/blob/main/docs/download-counts.md#bulk-queries
    for (let i = 0; i < unscoped.length; i += 128) batches.push(unscoped.slice(i, i + 128))
    for (const name of outdated) if (name.startsWith('@')) batches.push([name])

    for (const batch of batches) {
      try {
        const response = await $fetch<NpmDownloadStats | Record<string, NpmDownloadStats | null>>(`https://api.npmjs.org/downloads/point/${period}/${batch.join(',')}`, { headers, retry: 0 })
        // npm only keys the response by package when several are requested.
        const counts = (batch.length === 1 ? { [batch[0]!]: response } : response) as Record<string, NpmDownloadStats | null>
        await Promise.all(batch.map(async (name) => {
          const stats = { downloads: counts[name]?.downloads ?? 0, fetchedAt: Date.now() }
          known.set(name, stats)
          await kv.set(key(name), stats, { ttl: DOWNLOADS_TTL })
        }))
      } catch (err: any) {
        if (err?.status === 429) {
          console.warn(`npm downloads rate limited: ${packages.filter(name => !known.has(name)).length} packages without a count`)
          break
        }
        console.error(`Failed to fetch npm downloads of ${batch.join(', ')}: ${err}`)
        // Only a single-package request responds with 404: a bulk one has `null` for unpublished packages.
        if (err?.status === 404 && !known.has(batch[0]!)) known.set(batch[0]!, { downloads: 0 })
      }
    }

    return Object.fromEntries([...known].map(([name, { downloads }]) => [name, { downloads }]))
  }
}

const headers = {
  'user-agent': 'nuxt-api'
}
