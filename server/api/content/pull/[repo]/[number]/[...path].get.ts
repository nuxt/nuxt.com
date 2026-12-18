import { instancePullPath } from '#shared/utils/pull'
import { defineHandler, getRouterParam } from 'nuxt/server'

/**
 * The live endpoint, as a pull request previews it: the instance the PR replaces is pinned to its head commit.
 * Follows new pushes within the PR lookup's TTL, so no ISR rule.
 */
export default defineHandler(async (event) => {
  const target = pullTargetFromEvent(event)
  const segments = (getRouterParam(event, 'path', { decode: true }) ?? '').split('/').filter(Boolean)
  const key = instanceKeyFromSegments(segments)

  const preview = await resolvePullPreview(target)
  const content = await getInstanceForPull(preview, key)
  const url = new URL(event.req.url)
  url.pathname = `/__nuxt_content${url.pathname.slice(instancePullPath(key, target).length)}`
  return content.handler(new Request(url, event.req))
})
