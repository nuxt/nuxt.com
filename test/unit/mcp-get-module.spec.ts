import { createError } from 'h3'
import { describe, expect, it, vi } from 'vitest'

// The tool caches through Nitro's storage, which only exists inside a Nitro build.
vi.mock('nitro/cache', () => ({ defineCachedFunction: <T>(fn: T) => fn }))

const fetchMock = vi.hoisted(() => vi.fn())
vi.mock('nuxt/server', async importOriginal => ({
  ...await importOriginal<typeof import('nuxt/server')>(),
  serverFetch: async (_event: unknown, path: string) => {
    try {
      const data = await fetchMock(path)
      return new Response(JSON.stringify(data), { status: 200, headers: { 'content-type': 'application/json' } })
    } catch (error: unknown) {
      const err = error as { statusCode?: number, statusMessage?: string }
      if (err?.statusCode) {
        return new Response(null, { status: err.statusCode, statusText: err.statusMessage || '' })
      }
      throw error
    }
  }
}))
vi.stubGlobal('defineMcpTool', <T>(definition: T) => definition)
vi.stubGlobal('createError', createError)
vi.stubGlobal('useEvent', () => ({}))
vi.stubGlobal('fetchModules', async () => [i18n])

const i18n = { name: 'i18n', npm: '@nuxtjs/i18n', description: 'i18n features', category: 'Extensions', type: 'community' }

type Tool = { handler: (input: Record<string, unknown>) => Promise<any> }
const getModule = (await import('../../server/mcp/tools/modules/get-module')).default as unknown as Tool

describe('get-module', () => {
  it('resolves an npm package name to its module', async () => {
    // /api/v1/modules/<slug> knows slugs only, and 404s on npm names
    fetchMock.mockImplementation(async (url: string) => {
      if (url === '/api/v1/modules/i18n') return i18n
      if (url === '/api/v1/modules/health') return {}
      throw Object.assign(new Error('Not Found'), { statusCode: 404, statusMessage: 'Not Found' })
    })
    await expect(getModule.handler({ slug: '@nuxtjs/i18n' })).resolves.toMatchObject({ name: 'i18n', npm: '@nuxtjs/i18n', url: 'https://nuxt.com/modules/i18n' })
  })

  it('returns a clear message with the slug instead of generic Not Found on 404', async () => {
    fetchMock.mockRejectedValueOnce(Object.assign(new Error('404 Not Found'), { statusCode: 404, statusMessage: 'Not Found' }))

    await expect(getModule.handler({ slug: 'nonexistent-module' })).rejects.toMatchObject({
      statusCode: 404,
      message: 'Module not found: "nonexistent-module". Use list-modules to search available Nuxt modules.'
    })
  })
})
