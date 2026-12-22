import { createServer } from 'node:http'
import type { AddressInfo } from 'node:net'
import { afterEach, describe, expect, it, onTestFinished, vi } from 'vitest'
import { CONTENT_INSTANCE_KEYS } from '../../shared/utils/content'
import { instanceSource } from '../../server/utils/content/instances'
import { createStandaloneInstance, instanceSourceFor } from '../../utils/factory'
import { useStorage } from '../utils/content-runtime'

/**
 * comark-content validates the instance name it is given positionally, and throws at construction
 * on anything else. Mirrored from `INSTANCE_NAME` in comark-content's `content.js` (not exported).
 */
// eslint-disable-next-line regexp/prefer-w, regexp/use-ignore-case -- kept byte-identical to upstream so it can be diffed
const INSTANCE_NAME = /^[A-Za-z_][A-Za-z0-9_]*$/

describe('instanceSource', () => {
  it.each(['a'.repeat(40), undefined])('reads the pull revision instead of a build snapshot at %s', async (ref) => {
    const source = (title: string) => ({ keys: () => ['page.md'], getItem: () => `---\ntitle: ${title}\n---\n`, getItemRaw: () => null })
    const build = createStandaloneInstance('site', { source: source('Production') })
    const snapshot = await build.snapshot()
    expect(snapshot.items[0]?.data.title).toBe('Production')
    await useStorage().setItem('site/snapshot.json', { ...snapshot, ref })
    onTestFinished(() => useStorage().clear())
    const base = createStandaloneInstance('site', { source: { ...source('Main'), withRef: () => source('Preview') } })
    const preview = base.withRef('b'.repeat(40))
    expect((await preview.get('/page'))?.data.title).toBe('Preview')
  })

  it('retries a dropped GitHub connection while reading a pinned snapshot', async () => {
    let attempts = 0
    const server = createServer((req, res) => {
      if (++attempts === 1) req.socket.destroy()
      else res.end('# Installation')
    })
    await new Promise<void>(resolve => server.listen(0, '127.0.0.1', resolve))
    onTestFinished(() => {
      vi.unstubAllGlobals()
      server.close()
    })
    const request = fetch
    vi.stubGlobal('fetch', (url: string, init: RequestInit) => url.startsWith('https://api.github.com/')
      ? Promise.resolve(Response.json({ tree: [{ path: 'installation.md', type: 'blob' }] }))
      : request(`http://127.0.0.1:${(server.address() as AddressInfo).port}`, init))

    const source = instanceSourceFor('docs:4.x', true).withRef!('a'.repeat(40))
    expect(await source.getItem('installation.md')).toBe('# Installation')
    expect(attempts).toBe(2)
  })

  it('describes every instance the site serves', () => {
    expect(CONTENT_INSTANCE_KEYS.length).toBeGreaterThan(0)
    for (const key of CONTENT_INSTANCE_KEYS) {
      expect(() => instanceSource(key), key).not.toThrow()
    }
  })

  it('gives every instance a unique identifier in the content hub', () => {
    const names = CONTENT_INSTANCE_KEYS.map(key => instanceSource(key).name)
    expect(new Set(names).size).toBe(names.length)
    for (const key of CONTENT_INSTANCE_KEYS) {
      expect(instanceSource(key).name, key).toMatch(INSTANCE_NAME)
    }
  })

  it('gives every instance a repo, a branch and a content directory', () => {
    for (const key of CONTENT_INSTANCE_KEYS) {
      const { source } = instanceSource(key)
      expect(source.repo, key).toMatch(/^[\w.-]+\/[\w.-]+$/)
      expect(source.branch, key).toBeTruthy()
      expect(source.contentDir, key).toBeTruthy()
    }
  })

  it('mounts every instance under an absolute prefix', () => {
    for (const key of CONTENT_INSTANCE_KEYS) {
      expect(instanceSource(key).source.prefix, key).toMatch(/^\//)
    }
  })

  it('rejects an unknown instance key', () => {
    expect(() => instanceSource('docs:9.x' as never)).toThrow()
  })

  describe('site ref', () => {
    const SHA = 'a'.repeat(40)

    afterEach(() => vi.unstubAllEnvs())

    it('reads main in production', () => {
      vi.stubEnv('VERCEL_ENV', 'production')
      vi.stubEnv('VERCEL_GIT_COMMIT_SHA', SHA)
      expect(instanceSource('site').source.branch).toBe('main')
    })

    it('reads the built commit on a preview, so its code and content match', () => {
      vi.stubEnv('VERCEL_ENV', 'preview')
      vi.stubEnv('VERCEL_GIT_COMMIT_SHA', SHA)
      expect(instanceSource('site').source.branch).toBe(SHA)
    })

    it('lets NUXT_COM_BRANCH override the preview commit', () => {
      vi.stubEnv('VERCEL_ENV', 'preview')
      vi.stubEnv('VERCEL_GIT_COMMIT_SHA', SHA)
      vi.stubEnv('NUXT_COM_BRANCH', 'feat/x')
      expect(instanceSource('site').source.branch).toBe('feat/x')
    })

    it('leaves other instances on their branch', () => {
      vi.stubEnv('VERCEL_ENV', 'preview')
      vi.stubEnv('VERCEL_GIT_COMMIT_SHA', SHA)
      expect(instanceSource('examples').source.branch).toBe('main')
    })
  })
})
