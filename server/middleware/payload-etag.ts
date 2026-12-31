import { hash } from 'ohash'
import { CURRENT_DOCS_VERSION, getVersionByPath } from '#shared/utils/docs'
import { searchInstanceKeys } from '#shared/utils/content'
import { defineHandler, getRequestURL, useRuntimeConfig } from 'nuxt/server'

/**
 * A weak `etag` on `_payload.json`, so client-side navigation to these pages can send a
 * conditional request instead of always re-downloading the payload body.
 *
 * Vercel's edge answers `304` from a stored ISR entry once its response carries an `etag`.
 */
const ETAGGABLE_PREFIXES = [
  '/docs',
  '/blog',
  '/deploy',
  '/templates',
  '/design-kit',
  '/newsletter',
  '/video-courses',
  '/enterprise/agencies'
]

function isEtaggablePayload(pagePath: string): boolean {
  return ETAGGABLE_PREFIXES.some(prefix => pagePath === prefix || pagePath.startsWith(`${prefix}/`))
}

export default defineHandler(async (event) => {
  if (import.meta.dev) return

  const { pathname } = getRequestURL(event)
  if (!pathname.endsWith('/_payload.json')) return

  const pagePath = pathname.slice(0, -'/_payload.json'.length) || '/'
  if (!isEtaggablePayload(pagePath)) return

  try {
    // Docs payloads include the version's navigation alongside the site's blog tree.
    const keys = pagePath.startsWith('/docs/') ? searchInstanceKeys(getVersionByPath(pagePath) ?? CURRENT_DOCS_VERSION) : []
    const shas = await Promise.all(['site' as const, ...keys].map(key => resolveInstanceSha(key)))
    event.res.headers.set('etag', `W/"${useRuntimeConfig().app.buildId}-${hash(shas)}"`)
  } catch {
    // Never fail a payload request over a cache validator.
  }
})
