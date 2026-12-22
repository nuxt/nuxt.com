import { decodePath, hasProtocol, joinURL, withoutBase } from 'ufo'
import { localeRedirect } from '#shared/utils/l10n'
import { createError, defineHandler, matchRouteRules, sendRedirect } from 'nuxt/server'

/** The target of the site's redirect rule for an English path, as Nitro would send it. */
function redirectRuleFor(pathname: string): string | undefined {
  const redirect = matchRouteRules(pathname).redirect as string | { to: string, base?: string } | undefined
  if (!redirect) return
  const to = typeof redirect === 'string' ? redirect : redirect.to
  if (!to.endsWith('/**')) return to

  // The rules match case-insensitively but keep the rule's lowercase base: strip it from a lowercase copy, keep the path's case.
  const base = typeof redirect === 'string' ? undefined : redirect.base
  const rest = base ? pathname.slice(pathname.length - withoutBase(pathname.toLowerCase(), base.toLowerCase()).length) : pathname
  return joinURL(to.slice(0, -3), rest)
}

/**
 * Only localised docs pages are served under a locale prefix: everything else redirects,
 * to the localised index or to the English URL.
 */
export default defineHandler((event) => {
  const target = localeRedirect(decodePath(event.url.pathname) + event.url.search, redirectRuleFor)
  if (!target) return

  if (hasProtocol(target, { acceptRelative: true })) {
    throw createError({ status: 400, statusText: 'Invalid localised path' })
  }

  return sendRedirect(event, target, 302)
})
