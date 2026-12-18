import { CONTENT_INSTANCE_KEYS } from '#shared/utils/content'
import { getVersionByPath, WARMED_DOC_VERSIONS } from '#shared/utils/docs'

/** One push may update several versions of the same repository. */
export function impactedInstances(repo: string, branch: string): ContentInstanceKey[] {
  return CONTENT_INSTANCE_KEYS.filter((key) => {
    const { source } = instanceSource(key)
    return source.repo === repo && source.branch === branch
  })
}

/** Drop older docs versions from the URLs a push warms: they are still purged, and re-render on their next visit. */
export function isWarmedUrl(url: string): boolean {
  const version = getVersionByPath(url)
  return !version || (WARMED_DOC_VERSIONS as readonly string[]).includes(version)
}

/** Nuxt 4.7 keeps the query on cached payloads and omits the build id. */
export function payloadUrlForPage(path: string): string {
  const { pathname, search } = new URL(path, 'https://nuxt.com')
  return `${pathname.replace(/\/$/, '')}/_payload.json${search}`
}
