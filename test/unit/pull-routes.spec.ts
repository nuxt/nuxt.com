import { expect, it, vi } from 'vitest'
import { instanceKeyFromSegments } from '../../server/utils/content/instances'
import serve from '../../server/api/content/pull/[repo]/[number]/[...path].get'
import { requestEvent } from '../utils/request-event'

it('serves preview search snapshots through the same instance as the page', async () => {
  const preview = { instanceKey: 'docs:5.x', sha: 'a'.repeat(40) }
  const handler = vi.fn(() => new Response('{}'))
  const readPullInstance = vi.fn((_preview, _key, read) => read({ handler }))
  vi.stubGlobal('pullTargetFromEvent', () => ({ repo: 'nuxt', number: 1 }))
  vi.stubGlobal('resolvePullPreview', async () => preview)
  vi.stubGlobal('instanceKeyFromSegments', instanceKeyFromSegments)
  vi.stubGlobal('readPullInstance', readPullInstance)

  for (const path of ['get/docs/5.x/guide', 'snapshot/docs_5_x.json']) {
    await serve(requestEvent(`/api/content/pull/nuxt/1/docs/5.x/${path}`, { params: { path: `docs/5.x/${path}` } }))
    expect(readPullInstance).toHaveBeenLastCalledWith(preview, 'docs:5.x', expect.any(Function))
    expect(handler).toHaveBeenLastCalledWith(expect.objectContaining({ url: `https://nuxt.com/__nuxt_content/${path}` }))
  }
})
