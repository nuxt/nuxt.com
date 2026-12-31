import { withLeadingSlash } from 'ufo'
import { content } from '#server/content'
import { isL10nLocale, isLocalisedPage } from '#shared/utils/l10n'
import { createError, defineHandler, getRouterParam } from 'nuxt/server'

/**
 * A localised docs page: the English page at the instance's head commit, with the translations of
 * the pinned bundle substituted. Same shape as `/__nuxt_content/get/<path>`, plus `meta.l10n`.
 */
export default defineHandler(async (event) => {
  const locale = getRouterParam(event, 'locale', { decode: true })
  const path = withLeadingSlash(getRouterParam(event, 'path', { decode: true }) ?? '')
  if (!isL10nLocale(locale) || !isLocalisedPage(path)) {
    throw createError({ status: 404, statusText: 'Page not found' })
  }

  const [page, bundle] = await Promise.all([
    content.from(instanceFromPagePath(path)).get(path),
    getL10nBundle(locale)
  ])
  if (!page) {
    throw createError({ status: 404, statusText: 'Page not found' })
  }

  const startedAt = performance.now()
  try {
    return await localise(page, bundle)
  } catch (error) {
    console.error(`[l10n] could not localise ${path} in ${locale}, serving it in English`, error)
    return page
  } finally {
    recordDuration('l10n.localise.ms', startedAt, { locale })
  }
})
