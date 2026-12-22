import { withLeadingSlash } from 'ufo'
import { content } from '#server/content'
import { isL10nLocale, isLocalisedPage, type L10nEditorPage } from '#shared/utils/l10n'
import { createError, defineHandler, getRouterParam } from 'nuxt/server'

/** The segments of a localised page for the translation editor, and what the signed-in user's saves become. */
export default defineHandler(async (event): Promise<L10nEditorPage> => {
  const locale = getRouterParam(event, 'locale', { decode: true })
  const path = withLeadingSlash(getRouterParam(event, 'path', { decode: true }) ?? '')
  if (!isL10nLocale(locale) || !isLocalisedPage(path)) {
    throw createError({ status: 404, statusText: 'Page not found' })
  }

  const [{ user }, page, { bundle, glossary }] = await Promise.all([
    getUserSession(event),
    content.from(instanceFromPagePath(path)).get(path),
    getL10nSnapshot(locale)
  ])
  if (!page) {
    throw createError({ status: 404, statusText: 'Page not found' })
  }

  const [role, segments] = await Promise.all([
    user ? l10nRole(user, locale, { cached: true }) : null,
    editorSegments(page, bundle, glossary)
  ])

  const suggestions = role === 'translator' && translationsApp()
    ? await suggestionsFor(translationsGit().git, locale, segments.map(segment => segment.hash)).catch((error) => {
        console.error(`[l10n] could not list the ${locale} suggestions`, error?.message ?? error)
        return undefined
      })
    : undefined

  event.res.headers.set('cache-control', 'private, no-store')
  return { sha: bundle.sha, role, segments, ...(suggestions ? { suggestions } : {}) }
})
