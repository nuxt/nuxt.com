import { createError } from 'h3'
import { afterAll, beforeEach, describe, expect, it, vi } from 'vitest'
import { CHANGELOG_REPOS } from '../../server/utils/changelog'
import { requestEvent } from '../utils/request-event'

const RULES = vi.hoisted((): Record<string, { to: string, _redirectStripBase?: string }> => ({
  '/docs/4.x/guide/directory-structure/components': { to: '/docs/4.x/directory-structure/app/components' },
  '/docs/getting-started': { to: '/docs/getting-started/introduction' },
  '/docs/4.x/external-bounce': { to: 'https://evil.example/phish' },
  '/deploy/nuxthub': { to: '/deploy/vercel' }
}))

const getAgentDocumentMock = vi.fn()
const fetchRawReleasesMock = vi.fn()

vi.mock('nitropack/runtime', () => ({ defineCachedFunction: <T>(fn: T) => fn }))
vi.mock('#agent-discovery', () => ({ getAgentDocument: getAgentDocumentMock }))
vi.mock('nuxt/server', async importOriginal => ({
  ...await importOriginal<typeof import('nuxt/server')>(),
  matchRouteRules: (path: string) => ({ redirect: RULES[path.toLowerCase()] })
}))

vi.stubGlobal('createError', createError)
vi.stubGlobal('defineMcpTool', <T>(definition: T) => definition)
vi.stubGlobal('useEvent', () => ({}))
vi.stubGlobal('fetchRawReleases', fetchRawReleasesMock)

afterAll(() => vi.unstubAllGlobals())
beforeEach(() => {
  getAgentDocumentMock.mockReset()
  fetchRawReleasesMock.mockReset()
})

type Tool = {
  description: string
  inputSchema: { safeParse: (value: unknown) => { success: boolean, data?: unknown } }
  handler: (input: Record<string, unknown>) => Promise<unknown>
}

const getDeployProvider = (await import('../../server/mcp/tools/deploy/get-deploy-provider')).default as unknown as Tool
const getDocPage = (await import('../../server/mcp/tools/docs/get-documentation-page')).default as unknown as Tool
const getChangelog = (await import('../../server/mcp/tools/changelog/get-changelog')).default as unknown as Tool
const wellKnownFallback = (await import('../../server/routes/.well-known/[...slug]')).default
const mcpWellKnownFallback = (await import('../../server/routes/mcp/.well-known/[...slug]')).default

describe('get-deploy-provider', () => {
  it('aliases /deploy/aws to /deploy/aws-amplify', async () => {
    getAgentDocumentMock.mockImplementation(async (_event: unknown, path: string) =>
      path === '/deploy/aws-amplify' ? { markdown: '# AWS Amplify', canonicalUrl: 'https://nuxt.com/deploy/aws-amplify' } : undefined
    )

    await expect(getDeployProvider.handler({ path: '/deploy/aws' })).resolves.toBe('# AWS Amplify')
  })

  it('follows deploy route-rule redirects and suggests list-deploy-providers on miss', async () => {
    getAgentDocumentMock.mockImplementation(async (_event: unknown, path: string) =>
      path === '/deploy/vercel' ? { markdown: '# Vercel', canonicalUrl: 'https://nuxt.com/deploy/vercel' } : undefined
    )

    await expect(getDeployProvider.handler({ path: '/deploy/nuxthub' })).resolves.toBe('# Vercel')
    await expect(getDeployProvider.handler({ path: '/deploy/node-server' })).rejects.toMatchObject({
      statusCode: 404,
      message: 'Deploy provider not found: /deploy/node-server. Use list-deploy-providers to list available providers.'
    })
  })

  it('bounds path length and trims trailing slashes in linear time', async () => {
    expect(getDeployProvider.inputSchema.safeParse({ path: `${'/'.repeat(201)}a` }).success).toBe(false)

    getAgentDocumentMock.mockImplementation(async (_event: unknown, path: string) =>
      path === '/deploy/aws-amplify' ? { markdown: '# AWS Amplify', canonicalUrl: 'https://nuxt.com/deploy/aws-amplify' } : undefined
    )
    await expect(getDeployProvider.handler({ path: '/deploy/aws///' })).resolves.toBe('# AWS Amplify')

    const start = performance.now()
    await expect(getDeployProvider.handler({ path: `${'/'.repeat(50_000)}a` })).rejects.toMatchObject({ statusCode: 404 })
    expect(performance.now() - start).toBeLessThan(100)
  })
})

describe('get-documentation-page', () => {
  it('follows route-rule redirects for legacy and unversioned doc paths', async () => {
    getAgentDocumentMock.mockImplementation(async (_event: unknown, path: string) => {
      if (path === '/docs/4.x/directory-structure/app/components') {
        return { markdown: '# Components', canonicalUrl: 'https://nuxt.com/docs/4.x/directory-structure/app/components' }
      }
      if (path === '/docs/4.x/getting-started/introduction') {
        return { markdown: '# Introduction', canonicalUrl: 'https://nuxt.com/docs/4.x/getting-started/introduction' }
      }
      return undefined
    })

    await expect(getDocPage.handler({ path: '/docs/4.x/guide/directory-structure/components' })).resolves.toBe('# Components')
    await expect(getDocPage.handler({ path: '/docs/guide/directory-structure/components' })).resolves.toBe('# Components')
    await expect(getDocPage.handler({ path: '/docs/getting-started' })).resolves.toBe('# Introduction')
  })

  it('preserves explicit versions and /docs/examples without rewriting to current version', async () => {
    getAgentDocumentMock.mockResolvedValue(undefined)

    await expect(getDocPage.handler({ path: '/docs/3.x/missing' })).rejects.toMatchObject({ statusCode: 404 })
    await expect(getDocPage.handler({ path: '/docs/examples/missing' })).rejects.toMatchObject({ statusCode: 404 })
    expect(getAgentDocumentMock.mock.calls.map(call => call[1])).toEqual([
      '/docs/3.x/missing',
      '/docs/examples/missing'
    ])
  })

  it('does not follow external redirect targets', async () => {
    getAgentDocumentMock.mockResolvedValue(undefined)

    await expect(getDocPage.handler({ path: '/docs/4.x/external-bounce' })).rejects.toMatchObject({
      statusCode: 404
    })
    expect(getAgentDocumentMock).toHaveBeenCalledTimes(1)
  })
})

describe('get-changelog', () => {
  it('constrains repo to tracked CHANGELOG_REPOS and excludes untracked repos', () => {
    expect(getChangelog.description).not.toContain('nuxt-content/nuxt-studio')
    for (const repo of CHANGELOG_REPOS) {
      expect(getChangelog.inputSchema.safeParse({ repo }).success).toBe(true)
    }
    expect(getChangelog.inputSchema.safeParse({ repo: 'vuejs/core' }).success).toBe(false)
    expect(getChangelog.inputSchema.safeParse({ repo: 'nuxt-content/nuxt-studio' }).success).toBe(false)
  })
})

describe('.well-known fallback routes', () => {
  it('short-circuit unserved .well-known probes with a plain 404 Response', () => {
    const rootRes = wellKnownFallback(requestEvent('/.well-known/openid-configuration')) as Response
    expect(rootRes).toBeInstanceOf(Response)
    expect(rootRes.status).toBe(404)

    const mcpRes = mcpWellKnownFallback(requestEvent('/mcp/.well-known/oauth-protected-resource')) as Response
    expect(mcpRes).toBeInstanceOf(Response)
    expect(mcpRes.status).toBe(404)
  })
})
