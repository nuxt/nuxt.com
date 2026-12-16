import { CONTENT_INSTANCE_KEYS } from '#shared/utils/content'

/** One push may update several versions of the same repository. */
export function impactedInstances(repo: string, branch: string): ContentInstanceKey[] {
  return CONTENT_INSTANCE_KEYS.filter((key) => {
    const { source } = instanceSource(key)
    return source.repo === repo && source.branch === branch
  })
}

/** Nuxt 4.7 keeps the query on cached payloads and omits the build id. */
export function payloadUrlForPage(path: string): string {
  const { pathname, search } = new URL(path, 'https://nuxt.com')
  return `${pathname.replace(/\/$/, '')}/_payload.json${search}`
}
