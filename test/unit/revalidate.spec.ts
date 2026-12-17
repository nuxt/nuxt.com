import { createHmac } from 'node:crypto'
import { afterEach, beforeEach, describe, expect, it, vi } from 'vitest'
import { invalidateByTag, waitUntil } from '@vercel/functions'
import handler from '../../server/api/revalidate.post'
import { content } from '../../server/content'
import { instanceSource } from '../../server/utils/content/instances'
import { impactedInstances, isPurgedTag, isWarmedUrl, payloadUrlForPage } from '../../server/utils/content/webhook'
import { isTranslationsPush, rebuiltLocales } from '../../server/utils/l10n/webhook'
import { requestEvent } from '../utils/request-event'

vi.mock('@vercel/functions', () => ({ invalidateByTag: vi.fn(), waitUntil: vi.fn() }))
vi.mock('../../server/content', () => ({ content: { from: vi.fn() } }))
vi.mock('nuxt/server', async importOriginal => ({
  ...await importOriginal<typeof import('nuxt/server')>(),
  useRuntimeConfig: () => ({ webhookSecret: 'test' })
}))

function deliver(repo: string, ref = 'refs/heads/main', event = 'push', secret = 'test') {
  const body = { repository: { full_name: repo }, ref, commits: [{ modified: ['fr/locale.yml'] }] }
  const signature = createHmac('sha256', secret).update(JSON.stringify(body)).digest('hex')
  return handler(requestEvent('/api/revalidate', {
    method: 'POST', body, headers: { 'x-github-event': event, 'x-hub-signature-256': `sha256=${signature}` }
  }))
}

describe('GitHub revalidation webhook', () => {
  const from = vi.mocked(content.from)
  const refreshL10nBundles = vi.fn()
  const warm = vi.fn()
  const purge = vi.fn().mockResolvedValue(undefined)

  beforeEach(() => {
    vi.stubEnv('VERCEL_BYPASS_TOKEN', undefined)
    vi.stubEnv('NUXT_CLI_BRANCH', undefined)
    vi.stubGlobal('fetch', warm)
    vi.stubGlobal('$fetch', purge)
    vi.stubGlobal('instanceSource', instanceSource)
    vi.stubGlobal('impactedInstances', impactedInstances)
    vi.stubGlobal('payloadUrlForPage', payloadUrlForPage)
    vi.stubGlobal('isWarmedUrl', isWarmedUrl)
    vi.stubGlobal('isPurgedTag', isPurgedTag)
    vi.stubGlobal('isTranslationsPush', isTranslationsPush)
    vi.stubGlobal('rebuiltLocales', rebuiltLocales)
    vi.stubGlobal('refreshL10nBundles', refreshL10nBundles)
  })

  afterEach(() => {
    vi.unstubAllEnvs()
    vi.unstubAllGlobals()
    vi.clearAllMocks()
  })

  it('rejects an invalid signature before refreshing', async () => {
    await expect(deliver('nuxt/cli', 'refs/heads/main', 'push', 'wrong')).rejects.toMatchObject({ status: 401 })
    expect(from).not.toHaveBeenCalled()
  })

  it.each([
    ['nuxt/cli', 'refs/heads/main', 'ping'],
    ['nuxt/cli', 'refs/tags/main', 'push'],
    ['nuxt/cli', 'refs/heads/untracked', 'push'],
    ['other/cli', 'refs/heads/main', 'push']
  ])('ignores %s %s %s', async (repo, ref, event) => {
    await deliver(repo, ref, event)
    expect(from).not.toHaveBeenCalled()
    expect(refreshL10nBundles).not.toHaveBeenCalled()
  })

  it('refreshes every instance sharing the ref regardless of commit paths, then uses only the returned tags and warm URLs', async () => {
    vi.stubEnv('VERCEL_AUTOMATION_BYPASS_SECRET', 'preview')
    const tags = Array.from({ length: 16 }, (_, i) => `tag-${i}`)
    from.mockImplementation((key: string) => ({
      refresh: async () => ({
        from: 'old', to: 'new', changed: ['/ignored'], removed: [],
        tags: key === 'cli_4_x' ? tags : ['tag-0', 'extra'],
        urls: { warm: ['/search', `/${key}/_payload.json`] }
      })
    }))
    await deliver('nuxt/cli')
    expect(from.mock.calls).toEqual([['cli_4_x'], ['cli_5_x']])
    expect(vi.mocked(invalidateByTag).mock.calls).toEqual([[tags], [['extra']]])
    expect(waitUntil).toHaveBeenCalledOnce()
    expect(warm.mock.calls).toEqual(['/search', '/cli_4_x/_payload.json', '/cli_5_x/_payload.json'].map(path => [
      new URL(path, 'https://nuxt.com'), { headers: { 'x-vercel-protection-bypass': 'preview' } }
    ]))
    expect(purge).not.toHaveBeenCalled()
  })

  it('purges only the refreshed instance\'s set reads, not every page reading any instance', async () => {
    from.mockReturnValue({
      refresh: async () => ({
        from: 'old', to: 'new', changed: ['/blog/v4'], removed: [], navigation: true, urls: { warm: [] },
        tags: [
          'content:path:/blog/v4',
          'content:query', 'content:query:site', 'content:search', 'content:search:site',
          'content:list', 'content:list:site', 'content:navigation', 'content:navigation:site'
        ]
      })
    })
    await deliver('nuxt/nuxt.com')
    expect(invalidateByTag).toHaveBeenCalledWith([
      'content:path:/blog/v4', 'content:query', 'content:query:site', 'content:search:site', 'content:list:site', 'content:navigation:site'
    ])
  })

  it('purges older docs versions without warming them', async () => {
    from.mockReturnValue({
      refresh: async () => ({
        from: 'old', to: 'new', changed: ['/docs/3.x/guide'], removed: [], navigation: true, tags: ['content:navigation:docs_3_x'],
        urls: { warm: ['/docs/3.x/guide', '/docs/3.x/guide/_payload.json', '/docs/3.x/api', '/docs/3.x/api/_payload.json', '/docs/4.x/api', '/docs/5.x/api', '/docs/examples/hello', '/__nuxt_content/at/new/snapshot/docs_3_x.json'] }
      })
    })
    await deliver('nuxt/nuxt', 'refs/heads/3.x')
    expect(invalidateByTag).toHaveBeenCalledWith(['content:navigation:docs_3_x'])
    expect(warm.mock.calls.map(([url]) => url.pathname)).toEqual([
      '/docs/4.x/api', '/docs/5.x/api', '/docs/examples/hello', '/__nuxt_content/at/new/snapshot/docs_3_x.json'
    ])
  })

  it('does not invalidate or warm an unchanged head', async () => {
    from.mockReturnValue({ refresh: async () => ({ from: 'same', to: 'same', tags: ['tag'], urls: { warm: ['/'] } }) })
    await deliver('nuxt/cli', 'refs/heads/3.x')
    expect(from).toHaveBeenCalledWith('cli_3_x')
    expect(invalidateByTag).not.toHaveBeenCalled()
    expect(waitUntil).not.toHaveBeenCalled()
  })

  it('uses the original commit files for translations and purges their ISR entries separately', async () => {
    vi.stubEnv('VERCEL_BYPASS_TOKEN', 'isr')
    const path = '/docs/4.x/guide'
    refreshL10nBundles.mockResolvedValue([{ locale: 'fr', pages: [path], content: [path], indexableChanged: [path] }])
    await deliver('nuxt/translations')
    await vi.mocked(waitUntil).mock.calls[0]![0]
    expect(refreshL10nBundles).toHaveBeenCalledWith(['fr'])
    expect(from).not.toHaveBeenCalled()
    expect(invalidateByTag).not.toHaveBeenCalled()
    expect(purge.mock.calls.map(([url]) => url)).toEqual(expect.arrayContaining([
      `/fr${path}`, `/api/l10n/fr/get${path}`, '/api/l10n/fr/navigation/4.x', path, `${path}/_payload.json`,
      '/sitemap.xml', '/api/l10n/indexable', '/translations', '/translations/_payload.json'
    ]))
    expect(purge.mock.calls[0]![1].headers['x-prerender-revalidate']).toBe('isr')
  })
})

it('keeps the selected leaderboard period in the cached payload URL', () => {
  expect(payloadUrlForPage('/nuxters?period=30d')).toBe('/nuxters/_payload.json?period=30d')
})
