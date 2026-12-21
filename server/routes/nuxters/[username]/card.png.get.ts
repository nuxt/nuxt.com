import { isNuxtersPeriod } from '#shared/utils/nuxters'
import { createError, defineHandler, getQuery, getRouterParam, sendRedirect, serverFetch } from 'nuxt/server'

const META_TAG_RE = /<meta\b[^>]*>/gi

/**
 * Stable Nuxter card URL for GitHub profile READMEs: redirects to the og:image of the profile page.
 * Same as nuxt-og-image's `/_og/r/` resolver, but owned by us and one hop shorter for GitHub's image proxy.
 */
export default defineHandler(async (event) => {
  const username = getRouterParam(event, 'username', { decode: true })
  if (!username || !/^[a-z0-9-]{1,39}$/i.test(username)) {
    throw createError({ status: 400, statusText: 'Invalid GitHub username' })
  }

  // `?period=2024`: the card of that period (the profile falls back to all time without data).
  const period = getQuery(event).period
  const query = typeof period === 'string' && isNuxtersPeriod(period) ? `?period=${period}` : ''

  const res = await serverFetch(event, `/nuxters/${username}${query}` as `/${string}`, {
    headers: { accept: 'text/html' },
    forwardHeaders: false
  }).catch(() => {
    throw createError({ status: 502, statusText: 'Nuxter not found' })
  })
  if (!res.ok) {
    throw createError({ status: res.status === 404 ? 404 : 502, statusText: 'Nuxter not found' })
  }
  const html = await res.text()

  const image = ogImageFromHtml(html)
  if (!image) {
    throw createError({ status: 404, statusText: 'Nuxter card not found' })
  }

  event.res.headers.set('cache-control', 'public, max-age=3600, s-maxage=3600')
  return sendRedirect(event, image, 302)
})

function ogImageFromHtml(html: string): string | undefined {
  for (const [tag] of html.matchAll(META_TAG_RE)) {
    if (!/\bproperty=["']og:image["']/i.test(tag)) continue
    const content = tag.match(/\bcontent=["']([^"']+)["']/i)?.[1]
    if (content) return content.replaceAll('&amp;', '&')
  }
}
