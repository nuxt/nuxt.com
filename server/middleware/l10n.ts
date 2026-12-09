import { matchRouteRules } from 'nuxt/server'
import { hasProtocol, joinURL, withoutBase } from 'ufo'
import { localeRedirect } from '#shared/utils/l10n'

/** The target of the site's redirect rule for an English path, as Nitro would send it. */
function redirectRuleFor(pathname: string): string | undefined {
  const rule = matchRouteRules(pathname).redirect
  if (!rule) return
  if (typeof rule === 'string') return rule
  // Nitro v2 names the path a wildcard rule strips `_redirectStripBase`, Nitro v3 `base`.
  const redirect = rule as { to: string, _redirectStripBase?: string, base?: string }
  if (!redirect.to.endsWith('/**')) return redirect.to

  const stripBase = redirect._redirectStripBase ?? redirect.base
  const rest = stripBase ? withoutBase(pathname, stripBase) : pathname
  return joinURL(redirect.to.slice(0, -3), rest)
}

/**
 * Only localised docs pages are served under a locale prefix: everything else redirects,
 * to the localised index or to the English URL.
 */
export default defineEventHandler((event) => {
  const target = localeRedirect(event.path, redirectRuleFor)
  if (!target) return

  if (hasProtocol(target, { acceptRelative: true })) {
    throw createError({ statusCode: 400, statusMessage: 'Invalid localised path' })
  }

  return sendRedirect(event, target, 302)
})
