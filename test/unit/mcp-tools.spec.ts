import { createError } from 'h3'
import { afterAll, beforeEach, describe, expect, it, vi } from 'vitest'
import { CHANGELOG_REPOS } from '../../server/utils/changelog'
import { requestEvent } from '../utils/request-event'

const RULES = vi.hoisted((): Record<string, { to: string, base?: string }> => ({
  '/docs/4.x/guide/directory-structure/components': { to: '/docs/4.x/directory-structure/app/components' },
  '/docs/getting-started': { to: '/docs/getting-started/introduction' },
  '/docs/4.x/external-bounce': { to: 'https://evil.example/phish' },
  '/deploy/nuxthub': { to: '/deploy/vercel' },
  '/modules/google-fonts': { to: '/modules/fonts/migrating-from-google-fonts' },
  '/modules/dotenv': { to: '/docs/directory-structure/env' }
}))

const getAgentDocumentMock = vi.fn()
const fetchRawReleasesMock = vi.fn()
const fetchMock = vi.hoisted(() => vi.fn())
const fetchModulesMock = vi.fn()
const listInstancePagesMock = vi.fn()

vi.mock('nitro/cache', () => ({ defineCachedFunction: <T>(fn: T) => fn }))
vi.mock('ofetch', () => ({ $fetch: fetchMock }))
vi.mock('#agent-discovery', () => ({
  getAgentDocument: getAgentDocumentMock,
  getAgentSiteUrl: () => 'https://nuxt.com'
}))
vi.mock('nuxt/server', async importOriginal => ({
  ...await importOriginal<typeof import('nuxt/server')>(),
  matchRouteRules: (path: string) => ({ redirect: RULES[path.toLowerCase()] }),
  serverFetch: async (_event: unknown, path: string) => {
    try {
      const data = await fetchMock(path)
      return new Response(JSON.stringify(data), { status: 200, headers: { 'content-type': 'application/json' } })
    } catch (error: unknown) {
      const err = error as { statusCode?: number, statusMessage?: string }
      if (err?.statusCode) {
        return new Response(JSON.stringify({ statusCode: err.statusCode, message: err.statusMessage || '' }), {
          status: err.statusCode,
          statusText: err.statusMessage || '',
          headers: { 'content-type': 'application/json' }
        })
      }
      throw error
    }
  }
}))

vi.stubGlobal('createError', createError)
vi.stubGlobal('defineMcpTool', <T>(definition: T) => definition)
vi.stubGlobal('useEvent', () => ({}))
vi.stubGlobal('useRuntimeConfig', () => ({ github: { token: '' } }))
vi.stubGlobal('fetchRawReleases', fetchRawReleasesMock)
vi.stubGlobal('$fetch', fetchMock)
vi.stubGlobal('fetchModules', fetchModulesMock)
vi.stubGlobal('listInstancePages', listInstancePagesMock)

afterAll(() => vi.unstubAllGlobals())
beforeEach(() => {
  getAgentDocumentMock.mockReset()
  fetchRawReleasesMock.mockReset()
  fetchMock.mockReset()
  fetchModulesMock.mockReset()
  listInstancePagesMock.mockReset()
  fetchModulesMock.mockResolvedValue([])
  listInstancePagesMock.mockResolvedValue([])
})

type Tool = {
  description: string
  inputSchema: { safeParse: (value: unknown) => { success: boolean, data?: unknown } }
  handler: (input: Record<string, unknown>) => Promise<unknown>
}

const getDeployProvider = (await import('../../server/mcp/tools/deploy/get-deploy-provider')).default as unknown as Tool
const getBlogPost = (await import('../../server/mcp/tools/blog/get-blog-post')).default as unknown as Tool
const getDocPage = (await import('../../server/mcp/tools/docs/get-documentation-page')).default as unknown as Tool
const listDocPages = (await import('../../server/mcp/tools/docs/list-documentation-pages')).default as unknown as Tool
const listModules = (await import('../../server/mcp/tools/modules/list-modules')).default as unknown as Tool
const getModule = (await import('../../server/mcp/tools/modules/get-module')).default as unknown as Tool
const getChangelog = (await import('../../server/mcp/tools/changelog/get-changelog')).default as unknown as Tool
const diagnoseError = (await import('../../server/mcp/tools/errors/diagnose-nuxt-error')).default as unknown as Tool
const auditProject = (await import('../../server/mcp/tools/project/audit-nuxt-project')).default as unknown as Tool
const wellKnownFallback = (await import('../../server/routes/.well-known/[...slug]')).default
const mcpWellKnownFallback = (await import('../../server/routes/mcp/.well-known/[...slug]')).default

describe('get-deploy-provider & get-blog-post', () => {
  it('accepts bare slugs, trims trailing slashes, follows route-rule redirects, and rejects traversal or out-of-scope paths', async () => {
    getAgentDocumentMock.mockImplementation(async (_event: unknown, path: string) => {
      if (path === '/deploy/vercel') return { markdown: '# Vercel', canonicalUrl: 'https://nuxt.com/deploy/vercel' }
      if (path === '/deploy/cloudflare') return { markdown: '# Cloudflare', canonicalUrl: 'https://nuxt.com/deploy/cloudflare' }
      if (path === '/blog/v4') return { markdown: '# Nuxt 4', canonicalUrl: 'https://nuxt.com/blog/v4' }
      return undefined
    })

    await expect(getDeployProvider.handler({ path: '/deploy/cloudflare/' })).resolves.toBe('# Cloudflare')
    await expect(getDeployProvider.handler({ path: '/deploy/nuxthub' })).resolves.toBe('# Vercel')
    await expect(getDeployProvider.handler({ path: 'cloudflare' })).resolves.toBe('# Cloudflare')
    await expect(getBlogPost.handler({ path: 'v4' })).resolves.toBe('# Nuxt 4')

    expect(getDeployProvider.inputSchema.safeParse({ path: `${'/'.repeat(201)}a` }).success).toBe(false)
    await expect(getDeployProvider.handler({ path: '/deploy/node-server' })).rejects.toMatchObject({
      statusCode: 404,
      message: 'Deploy provider not found: /deploy/node-server. Use list-deploy-providers to list available providers.'
    })

    getAgentDocumentMock.mockClear()
    await expect(getBlogPost.handler({ path: '/docs/4.x/getting-started/introduction' })).rejects.toMatchObject({ statusCode: 404 })
    await expect(getBlogPost.handler({ path: '/blog/../secret' })).rejects.toMatchObject({ statusCode: 404 })
    await expect(getDeployProvider.handler({ path: '/deploy/../secret' })).rejects.toMatchObject({ statusCode: 404 })
    expect(getAgentDocumentMock).not.toHaveBeenCalled()
  })
})

describe('get-documentation-page', () => {
  it('follows route-rule redirects, normalizes raw/.md paths, and rejects external bounces', async () => {
    getAgentDocumentMock.mockImplementation(async (_event: unknown, path: string) => {
      if (path === '/docs/4.x/directory-structure/app/components') return { markdown: '# Components', canonicalUrl: 'https://nuxt.com/docs/4.x/directory-structure/app/components' }
      if (path === '/docs/4.x/getting-started/introduction') return { markdown: '# Introduction', canonicalUrl: 'https://nuxt.com/docs/4.x/getting-started/introduction' }
      return undefined
    })

    await expect(getDocPage.handler({ path: '/docs/4.x/guide/directory-structure/components' })).resolves.toBe('# Components')
    await expect(getDocPage.handler({ path: '/docs/guide/directory-structure/components' })).resolves.toBe('# Components')
    await expect(getDocPage.handler({ path: '/docs/getting-started' })).resolves.toBe('# Introduction')
    await expect(getDocPage.handler({ path: '/raw/docs/4.x/getting-started/introduction.md' })).resolves.toBe('# Introduction')

    getAgentDocumentMock.mockClear()
    await expect(getDocPage.handler({ path: '/docs/3.x/missing' })).rejects.toMatchObject({ statusCode: 404 })
    await expect(getDocPage.handler({ path: '/docs/examples/missing' })).rejects.toMatchObject({ statusCode: 404 })
    await expect(getDocPage.handler({ path: '/docs/4.x/external-bounce' })).rejects.toMatchObject({ statusCode: 404 })
    expect(getAgentDocumentMock.mock.calls.map(c => c[1])).toEqual(['/docs/3.x/missing', '/docs/examples/missing', '/docs/4.x/external-bounce'])
  })

  it('derives module MCP hints from the module registry on 404 and includes section hints on truncation', async () => {
    getAgentDocumentMock.mockResolvedValue(undefined)
    fetchModulesMock.mockResolvedValue([
      { name: 'content', npm: '@nuxt/content', mcp: 'https://content.nuxt.com/mcp' }
    ])
    listInstancePagesMock.mockResolvedValue([
      { title: 'Error Handling', path: '/docs/4.x/getting-started/error-handling', description: 'Errors' }
    ])

    await expect(getDocPage.handler({ path: '/docs/4.x/getting-started/content' })).rejects.toMatchObject({
      statusCode: 404,
      message: expect.stringContaining('https://content.nuxt.com/mcp')
    })

    const longDoc = `# Long\n\n## Overview\n\n${'a'.repeat(30_500)}\n\n## API\n\nDetails`
    getAgentDocumentMock.mockResolvedValueOnce({ markdown: longDoc, canonicalUrl: 'https://nuxt.com/docs/4.x/long' })
    const truncated = await getDocPage.handler({ path: '/docs/4.x/long' }) as string
    expect(truncated).toContain('Available sections: Overview, API.')
  })
})

describe('list-documentation-pages', () => {
  it('ranks partial multi-word matches by title/path and leaves whitespace-only search unfiltered', async () => {
    listInstancePagesMock.mockImplementation(async (key: string) =>
      key === 'docs:4.x'
        ? [
            { title: '<NuxtTime>', path: '/docs/4.x/api/components/nuxt-time', description: 'Renders server time' },
            { title: 'Server Engine', path: '/docs/4.x/guide/concepts/server-engine', description: 'Nitro architecture' }
          ]
        : []
    )

    const ranked = await listDocPages.handler({ version: '4.x', search: 'server engine routing' }) as Array<{ path: string }>
    expect(ranked[0]?.path).toBe('/docs/4.x/guide/concepts/server-engine')

    const all = await listDocPages.handler({ version: '4.x', search: '   ' }) as Array<{ path: string }>
    expect(all).toHaveLength(2)
  })
})

describe('get-changelog', () => {
  it('constrains repos, filters by from/to semver bounds, and rejects malformed bounds with 400', async () => {
    expect(getChangelog.description).not.toContain('nuxt-content/nuxt-studio')
    for (const repo of CHANGELOG_REPOS) {
      expect(getChangelog.inputSchema.safeParse({ repo }).success).toBe(true)
    }
    expect(getChangelog.inputSchema.safeParse({ repo: 'vuejs/core' }).success).toBe(false)

    fetchRawReleasesMock.mockResolvedValue([
      { repo: 'nuxt/nuxt', tag: 'v4.7.1', title: 'v4.7.1', date: '2026-12-10', url: 'https://github.com/nuxt/nuxt/releases/tag/v4.7.1', markdown: 'Fix routeRules' },
      { repo: 'nuxt/nuxt', tag: 'v4.6.4', title: 'v4.6.4', date: '2026-11-20', url: 'https://github.com/nuxt/nuxt/releases/tag/v4.6.4', markdown: 'Patch' },
      { repo: 'nuxt/nuxt', tag: 'v4.5.2', title: 'v4.5.2', date: '2026-10-01', url: 'https://github.com/nuxt/nuxt/releases/tag/v4.5.2', markdown: 'Old' }
    ])

    const res = await getChangelog.handler({ repo: 'nuxt/nuxt', from: '4.5.2', to: '4.7.1', limit: 10 }) as Array<{ tag: string }>
    expect(res.map(r => r.tag)).toEqual(['v4.7.1', 'v4.6.4'])

    await expect(getChangelog.handler({ repo: 'nuxt/nuxt', from: '4.5', limit: 5 })).rejects.toMatchObject({ statusCode: 400 })
    await expect(getChangelog.handler({ repo: 'nuxt/nuxt', from: '4.5.2garbage', limit: 5 })).rejects.toMatchObject({ statusCode: 400 })
    await expect(getChangelog.handler({ repo: 'nuxt/nuxt', to: '4.5.2.1', limit: 5 })).rejects.toMatchObject({ statusCode: 400 })
  })
})

describe('list-modules & get-module', () => {
  it('supports tokenized search, compatibility filtering, superseded redirects, and blocks unsafe slugs', async () => {
    const fonts = {
      name: 'fonts',
      npm: '@nuxt/fonts',
      type: 'official',
      description: 'Plug-and-play web font optimization',
      category: 'Fonts',
      compatibility: { nuxt: '>=3.0.0' },
      providers: [{ name: 'google', label: 'Google Fonts' }],
      stats: { version: '0.11.0', downloads: 500_000, stars: 1000 }
    }
    fetchModulesMock.mockResolvedValue([fonts])
    fetchMock.mockImplementation(async (url: string) => {
      if (url === '/api/v1/modules') return { modules: [fonts], stats: {} }
      if (url === '/api/v1/modules/fonts') return fonts
      if (url === '/api/v1/modules/health') return { fonts: { score: 92, status: 'optimal', color: '#22c55e' } }
      throw Object.assign(new Error('404'), { statusCode: 404 })
    })

    const listed = await listModules.handler({ search: 'google fonts', compatibility: '4.x', sort: 'downloads', order: 'desc' }) as { modules: Array<{ name: string }> }
    expect(listed.modules.map(m => m.name)).toEqual(['fonts'])

    const mod = await getModule.handler({ slug: '@nuxtjs/google-fonts' }) as { name: string, note?: string, health?: { score: number } }
    expect(mod).toMatchObject({ name: 'fonts', health: { score: 92 } })
    expect(mod.note).toContain('/modules/fonts/migrating-from-google-fonts')

    fetchMock.mockClear()
    await expect(getModule.handler({ slug: '../health' })).rejects.toMatchObject({ statusCode: 404 })
    expect(fetchMock).not.toHaveBeenCalled()
  })

  it('rejects instead of caching an empty list when /api/v1/modules returns an error response', async () => {
    fetchMock.mockImplementation(async (url: string) => {
      if (url === '/api/v1/modules') throw Object.assign(new Error('Upstream error'), { statusCode: 503, statusMessage: 'Service Unavailable' })
      if (url === '/api/v1/modules/health') return {}
      throw Object.assign(new Error('404'), { statusCode: 404 })
    })

    await expect(listModules.handler({ sort: 'downloads', order: 'desc' })).rejects.toMatchObject({ statusCode: 503 })
  })
})

describe('diagnose-nuxt-error & GitHub search security', () => {
  it('resolves Nostics docs, enforces is:public, sanitizes injected qualifiers/booleans, and filters out-of-scope repos', async () => {
    const { searchGitHubIssues, sanitizeGitHubQuery } = await import('../../layers/nuxi/server/utils/search-github-issues')

    expect(sanitizeGitHubQuery('org:private-org repo:other/secret -is:public (foo) OR bar')).toBe('org private-org repo other/secret is public foo or bar')

    getAgentDocumentMock.mockResolvedValueOnce({ markdown: '# NUXT_E1001\n\nHydration', canonicalUrl: 'https://nuxt.com/docs/4.x/errors/e1001' })
    const diag = await diagnoseError.handler({ query: 'NUXT_E1001', version: '4.x', includeIssues: false }) as { errorDoc?: { code: string } }
    expect(diag.errorDoc?.code).toBe('NUXT_E1001')

    fetchMock.mockResolvedValueOnce({
      total_count: 2,
      items: [
        { title: 'Public bug', number: 1, state: 'open', html_url: 'https://github.com/nuxt/nuxt/issues/1', created_at: new Date().toISOString(), body: 'details', comments: 0, labels: [], repository_url: 'https://api.github.com/repos/nuxt/nuxt' },
        { title: 'Out of scope', number: 2, state: 'open', html_url: 'https://github.com/other/secret/issues/2', created_at: new Date().toISOString(), body: 'secret', comments: 0, labels: [], repository_url: 'https://api.github.com/repos/other/secret' }
      ]
    })

    const res = await searchGitHubIssues({ query: 'org:other is:private OR token', limit: 5 })
    const decodedQ = decodeURIComponent(new URL(String(fetchMock.mock.calls.at(-1)?.[0])).searchParams.get('q') ?? '')
    expect(decodedQ).toContain('is:issue is:public')
    expect(decodedQ).not.toContain('org:other')
    expect(decodedQ).not.toMatch(/\bOR\b/)
    expect('issues' in res ? res.issues?.map(i => i.repo) : []).toEqual(['nuxt/nuxt'])

    const badRepo = await searchGitHubIssues({ query: 'bug', repo: 'nuxt/nuxt is:private' })
    expect('error' in badRepo ? badRepo.error : '').toContain('Invalid repository')
  })
})

describe('audit-nuxt-project', () => {
  it('verifies installed ranges against latest release, ignores 0.0.0 sentinel and prototype keys, and lists module MCPs', async () => {
    fetchMock.mockImplementation(async (url: string) => {
      if (url === '/api/v1/modules?version=all') {
        return {
          modules: [
            { name: 'ui', npm: '@nuxt/ui', compatibility: { nuxt: '>=4.0.0' }, stats: { version: '4.11.2' }, mcp: 'https://ui.nuxt.com/mcp' },
            { name: 'i18n', npm: '@nuxtjs/i18n', compatibility: { nuxt: '>=3.0.0' }, stats: { version: '9.5.3' } },
            { name: 'icon', npm: '@nuxt/icon', compatibility: { nuxt: '>=3.0.0' }, stats: { version: '0.0.0' } },
            { name: 'sentry', npm: '@sentry/nuxt', compatibility: { nuxt: '^3.0.0' }, stats: { version: '9.1.0' } },
            { name: 'old-mod', npm: 'nuxt-old-mod', compatibility: { nuxt: '^2.0.0' }, stats: { version: '1.2.0' } }
          ]
        }
      }
      return {
        'ui': { score: 95, status: 'optimal', color: '#22c55e' },
        'sentry': { score: 83, status: 'stable', color: '#84cc16' },
        'old-mod': { score: 30, status: 'critical', color: '#ef4444' }
      }
    })

    const res = await auditProject.handler({
      dependencies: {
        'nuxt': '^4.6.4',
        '@nuxt/ui': '^4.11.0',
        '@nuxtjs/i18n': '^7.3.1',
        '@nuxt/icon': '^1.0.0',
        '@sentry/nuxt': '^9.0.0',
        'nuxt-old-mod': '^1.0.0',
        '@nuxtjs/google-fonts': '^3.2.0',
        'dotenv': '^16.0.0',
        'constructor': '1.0.0'
      },
      target: '4.x'
    }) as {
      summary: Record<string, number | string | null>
      modules: Array<{ npm: string, status: string, latestVersion?: string, note?: string }>
      recommendedMcps?: Array<{ npm: string, mcp: string }>
    }

    expect(res.summary).toMatchObject({ compatible: 1, verifyCompat: 3, incompatible: 1, deprecated: 1 })
    expect(res.modules.find(m => m.npm === '@nuxt/ui')?.status).toBe('compatible')
    expect(res.modules.find(m => m.npm === '@nuxtjs/i18n')?.status).toBe('verify-compat')
    expect(res.modules.find(m => m.npm === '@nuxt/icon')?.latestVersion).toBeUndefined()
    expect(res.modules.find(m => m.npm === 'nuxt-old-mod')?.status).toBe('incompatible')
    expect(res.modules.find(m => m.npm === '@nuxtjs/google-fonts')?.status).toBe('deprecated')
    expect(res.modules.find(m => m.npm === 'dotenv')).toBeUndefined()
    expect(res.modules.find(m => m.npm === 'constructor')).toBeUndefined()
    expect(res.recommendedMcps).toEqual([{ npm: '@nuxt/ui', mcp: 'https://ui.nuxt.com/mcp' }])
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
