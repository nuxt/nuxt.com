import { createHash } from 'node:crypto'
import { getCache } from '@vercel/functions'
import type { Driver } from 'unstorage'
import memoryDriver from 'unstorage/drivers/memory'
import vercelRuntimeCache from 'unstorage/drivers/vercel-runtime-cache'

/**
 * SHA-addressed content is immutable, so it can be cached for a long time.
 */
const TTL = 60 * 60 * 24

/** Whether the Vercel Runtime Cache is available */
function cacheAvailable(): boolean {
  return !import.meta.dev && Boolean(process.env.VERCEL)
}

/** Each deployment may parse differently and follows its own live content head. */
export function contentCacheDriver(instanceKey: string): Driver {
  if (!cacheAvailable()) return memoryDriver()
  return vercelRuntimeCache({
    base: `content:${process.env.VERCEL_DEPLOYMENT_ID}:${instanceKey}`,
    ttl: TTL
  })
}

/**
 * Driver backing the ref pointers: `(repo, branch, content dir) -> commit sha`.
 * The caller supplies the bounded default TTL; individual entries may write a shorter one.
 *
 * Vercel Runtime Cache is regional, so a plain write only reaches the region that handled the request.
 *
 * Each ref entry is tagged with `githubRefTag(key)` so a forced refresh can invalidate that pointer everywhere.
 */
export function githubRefCacheDriver(ttl: number): Driver {
  if (!cacheAvailable()) return memoryDriver()
  return vercelRuntimeCache({
    base: 'github:refs',
    ttl
  })
}

/**
 * The cache tag for a ref key
 */
export function githubRefTag(key: string): string {
  return `ref-${createHash('sha1').update(key).digest('hex')}`
}

/**
 * Globally expire the ref pointer keyed by `key`.
 *
 * No-op outside Vercel Runtime Cache (dev, tests): nothing to expire there.
 */
export async function expireGithubRef(key: string): Promise<void> {
  if (!cacheAvailable()) return
  await getCache().expireTag(githubRefTag(key))
}
