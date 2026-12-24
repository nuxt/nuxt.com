import { createHmac } from 'node:crypto'
import { afterEach, beforeEach, describe, expect, it, vi } from 'vitest'
import { invalidateByTag, waitUntil } from '@vercel/functions'
import handler from '../../server/api/revalidate.post'
import { content } from '../../server/content'
import { emitNuxtBlogPublished } from '../../server/mcp/events/blog-published'
import { emitNuxtReleasePublished } from '../../server/mcp/events/release-published'
import { instanceSource } from '../../server/utils/content/instances'
import { impactedInstances, isWarmedUrl, payloadUrlForPage } from '../../server/utils/content/webhook'
import { isTranslationsPush, rebuiltLocales } from '../../server/utils/l10n/webhook'
import { requestEvent } from '../utils/request-event'

const purge = vi.hoisted(() => vi.fn().mockResolvedValue(undefined))
vi.mock('ofetch', () => ({ $fetch: purge }))
vi.mock('@vercel/functions', () => ({ invalidateByTag: vi.fn(), waitUntil: vi.fn() }))
vi.mock('../../server/content', () => ({ content: { from: vi.fn() } }))
vi.mock('../../server/mcp/events/blog-published', () => ({ emitNuxtBlogPublished: vi.fn(async () => {}) }))
vi.mock('../../server/mcp/events/release-published', () => ({ emitNuxtReleasePublished: vi.fn(async () => {}) }))
// The changelog's cached fetchers need Nitro storage; only its repository list is used here.
vi.mock('nitro/cache', () => ({ defineCachedFunction: (fn: unknown) => fn }))
vi.mock('nuxt/server', async importOriginal => ({
  ...await importOriginal<typeof import('nuxt/server')>(),
  useRuntimeConfig: () => ({ webhookSecret: 'test' })
}))

function deliver(repo: string, ref = 'refs/heads/main', event = 'push', secret = 'test', extra: Record<string, unknown> = {}) {
  const body = { repository: { full_name: repo }, ref, commits: [{ modified: ['fr/locale.yml'] }], ...extra }
  const signature = createHmac('sha256', secret).update(JSON.stringify(body)).digest('hex')
  return handler(requestEvent('/api/revalidate', {
    method: 'POST', body, headers: { 'x-github-event': event, 'x-hub-signature-256': `sha256=${signature}` }
  }))
}

describe('GitHub revalidation webhook', () => {
  const from = vi.mocked(content.from)
  const refreshL10nBundles = vi.fn()
  const warm = vi.fn()

  beforeEach(() => {
    vi.stubEnv('VERCEL_BYPASS_TOKEN', undefined)
    vi.stubEnv('NUXT_CLI_BRANCH', undefined)
    vi.stubGlobal('fetch', warm)
    vi.stubGlobal('instanceSource', instanceSource)
    vi.stubGlobal('impactedInstances', impactedInstances)
    vi.stubGlobal('payloadUrlForPage', payloadUrlForPage)
    vi.stubGlobal('isWarmedUrl', isWarmedUrl)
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

  it('warms at most 8 URLs at a time, so a navigation change does not flood the deployment', async () => {
    const urls = Array.from({ length: 20 }, (_, i) => `/docs/4.x/page-${i}`)
    from.mockReturnValue({ refresh: async () => ({ from: 'old', to: 'new', changed: [], removed: [], tags: [], urls: { warm: urls } }) })
    let active = 0
    let peak = 0
    warm.mockImplementation(async () => {
      peak = Math.max(peak, ++active)
      await new Promise(resolve => setTimeout(resolve, 1))
      active--
    })
    await deliver('nuxt/nuxt', 'refs/heads/4.x')
    await vi.mocked(waitUntil).mock.calls[0]![0]
    expect(warm).toHaveBeenCalledTimes(20)
    expect(peak).toBe(8)
  })

  it('purges non-current docs and CLI pages without warming them', async () => {
    from.mockReturnValue({
      refresh: async () => ({
        from: 'old', to: 'new', changed: ['/docs/3.x/guide'], removed: [], navigation: true, tags: ['content:navigation:docs_3_x'],
        urls: { warm: ['/docs/2.x/guide', '/docs/3.x/guide/_payload.json', '/docs/4.x/api', '/docs/5.x/api', '/docs/5.x/api/commands/add/_payload.json', '/docs/examples/hello', '/__nuxt_content/at/new/snapshot/docs_3_x.json'] }
      })
    })
    await deliver('nuxt/nuxt', 'refs/heads/3.x')
    expect(invalidateByTag).toHaveBeenCalledWith(['content:navigation:docs_3_x'])
    expect(warm.mock.calls.map(([url]) => url.pathname)).toEqual([
      '/docs/4.x/api', '/docs/examples/hello', '/__nuxt_content/at/new/snapshot/docs_3_x.json'
    ])
  })

  it.each([
    ['nuxt/examples', 'main', 'examples', ['docs:4.x', 'cli:4.x']],
    ['nuxt/cli', 'main', 'cli_4_x', ['docs:4.x', 'examples']],
    ['nuxt/nuxt', '4.x', 'docs_4_x', ['cli:4.x', 'examples']]
  ] as const)('warms the rest of the current sidebar when %s navigation changes', async (repo, branch, instance, siblings) => {
    const paths = { 'docs:4.x': '/docs/4.x/guide', 'cli:4.x': '/docs/4.x/api/commands/add', 'examples': '/docs/examples/hello' }
    const list = vi.fn(async (key: keyof typeof paths) => [{ path: paths[key] }])
    vi.stubGlobal('listInstancePages', list)
    from.mockImplementation((name: string) => ({
      refresh: async () => ({
        from: 'old', to: 'new', changed: [], removed: [], navigation: true, tags: [`content:navigation:${name}`],
        urls: { warm: [`/__nuxt_content/at/new/snapshot/${name}.json`] }
      })
    }))
    await deliver(repo, `refs/heads/${branch}`)
    expect(waitUntil).toHaveBeenCalledBefore(list)
    expect(warm).toHaveBeenCalledBefore(list)
    await Promise.all(vi.mocked(waitUntil).mock.calls.map(([work]) => work))
    expect(list.mock.calls.map(([key]) => key)).toEqual(siblings)
    expect(warm.mock.calls.map(([url]) => url.pathname).sort()).toEqual([
      `/__nuxt_content/at/new/snapshot/${instance}.json`,
      ...(repo === 'nuxt/cli' ? ['/__nuxt_content/at/new/snapshot/cli_5_x.json'] : []),
      ...siblings.flatMap(key => [paths[key], `${paths[key]}/_payload.json`])
    ].sort())
  })

  it('purges and warms the instances that refreshed when another fails, then fails so the delivery can be redelivered', async () => {
    from.mockImplementation((key: string) => ({
      refresh: async () => {
        if (key === 'cli_5_x') throw new Error('GitHub is down')
        return { from: 'old', to: 'new', changed: [], removed: [], tags: ['cli-4'], urls: { warm: ['/cli-4'] } }
      }
    }))
    await expect(deliver('nuxt/cli')).rejects.toThrow('GitHub is down')
    expect(vi.mocked(invalidateByTag).mock.calls).toEqual([[['cli-4']]])
    await vi.mocked(waitUntil).mock.calls[0]![0]
    expect(warm.mock.calls.map(([url]) => url.pathname)).toEqual(['/cli-4'])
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

  it('notifies MCP subscribers once per blog post the push made public', async () => {
    // Before the push: `/blog/edited` was public, `/blog/was-draft` a draft, `/blog/new` absent.
    const before = { '/blog/edited': { title: 'Edited' }, '/blog/was-draft': { title: 'Draft', draft: true } }
    const after = {
      '/blog/edited': { title: 'Edited again' },
      '/blog/was-draft': { title: 'Now public' },
      '/blog/new': { title: 'Nuxt 5', category: 'Release', date: '2026-12-17' },
      '/blog/still-draft': { title: 'WIP', draft: true }
    }
    const read = (docs: Record<string, Record<string, unknown>>) => async (path: string) => docs[path] ? { path, data: docs[path] } : null
    const dispose = vi.fn()
    from.mockReturnValue({
      refresh: async () => ({
        from: 'old', to: 'new', changed: [...Object.keys(after), '/showcase'], removed: [], tags: [], urls: { warm: [] }
      }),
      get: read(after),
      withRef: (ref: string) => ({ get: ref === 'old' ? read(before) : null, dispose })
    })
    await deliver('nuxt/nuxt.com')
    await vi.mocked(waitUntil).mock.calls[0]![0]
    expect(vi.mocked(emitNuxtBlogPublished).mock.calls.map(([post]) => post)).toEqual([
      expect.objectContaining({ path: '/blog/was-draft', title: 'Now public', category: 'Article' }),
      expect.objectContaining({ path: '/blog/new', title: 'Nuxt 5', category: 'Release', date: '2026-12-17' })
    ])
    expect(dispose).toHaveBeenCalledOnce()
  })

  it('invalidates and warms the site even when the previous blog post cannot be read', async () => {
    const dispose = vi.fn()
    const path = '/blog/new'
    const tag = `content:path:${path}`
    from.mockReturnValue({
      refresh: async () => ({ from: 'old', to: 'new', changed: [path], removed: [], tags: [tag], urls: { warm: [path] } }),
      get: async () => ({ path, data: { title: 'New' } }),
      withRef: () => ({ get: vi.fn().mockRejectedValue(new Error('GitHub is down')), dispose })
    })
    expect(await deliver('nuxt/nuxt.com')).toMatchObject({ published: [] })
    expect(invalidateByTag).toHaveBeenCalledWith([tag])
    await vi.mocked(waitUntil).mock.calls[0]![0]
    expect(warm.mock.calls.map(([url]) => url.pathname)).toEqual([path])
    expect(emitNuxtBlogPublished).not.toHaveBeenCalled()
    expect(dispose).toHaveBeenCalledOnce()
  })

  it('refreshes the changelog and notifies MCP subscribers for a published release', async () => {
    vi.stubEnv('VERCEL_BYPASS_TOKEN', 'isr')
    const release = { tag_name: 'v4.3.0', name: 'v4.3.0', body: 'Notes', html_url: 'https://github.com/nuxt/nuxt/releases/v4.3.0', published_at: '2026-12-17T00:00:00Z' }
    await deliver('nuxt/nuxt', undefined, 'release', 'test', { action: 'published', release })
    await vi.mocked(waitUntil).mock.calls[0]![0]
    expect(purge.mock.calls.map(([url]) => url)).toEqual(['/changelog', '/raw/changelog.md'])
    expect(emitNuxtReleasePublished).toHaveBeenCalledWith(expect.objectContaining({ repo: 'nuxt/nuxt', tag: 'v4.3.0', body: 'Notes' }))
    expect(from).not.toHaveBeenCalled()
  })

  it.each([
    ['a draft', 'nuxt/nuxt', { draft: true }],
    ['a prerelease', 'nuxt/nuxt', { prerelease: true }],
    ['an untracked repository', 'someone/else', {}]
  ])('ignores a release from %s', async (_, repo, flags) => {
    const release = { tag_name: 'v1', html_url: 'https://github.com/x/releases/v1', ...flags }
    await deliver(repo, undefined, 'release', 'test', { action: 'published', release })
    expect(emitNuxtReleasePublished).not.toHaveBeenCalled()
    expect(purge).not.toHaveBeenCalled()
  })
})

it('keeps the selected leaderboard period in the cached payload URL', () => {
  expect(payloadUrlForPage('/nuxters?period=30d')).toBe('/nuxters/_payload.json?period=30d')
})
