import type { NavigationItem } from 'comark-content'
import { isDocVersion } from '#shared/utils/docs'
import { createError, defineHandler, getRouterParam } from 'nuxt/server'

/** Drop fields the client never reads off a nav item — `stem` is only ever read from page frontmatter. */
function withoutStem(items: NavigationItem[]): NavigationItem[] {
  return items.map(({ stem: _stem, children, ...item }) => ({
    ...item,
    ...(children ? { children: withoutStem(children) } : {})
  }))
}

export default defineHandler(async (event): Promise<NavigationItem[]> => {
  const version = getRouterParam(event, 'version', { decode: true })
  if (!version || !isDocVersion(version)) {
    throw createError({ status: 404, statusText: 'Unknown docs version' })
  }
  return withoutStem(await docTree(version))
})
