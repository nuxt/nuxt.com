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
const fetchRepoReleasesMock = vi.fn()
const fetchMock = vi.fn()
const fetchModulesMock = vi.fn()
const listInstancePagesMock = vi.fn()

vi.mock('nitropack/runtime', () => ({ defineCachedFunction: <T>(fn: T) => fn }))
vi.mock('#agent-discovery', () => ({
  getAgentDocument: getAgentDocumentMock,
  getAgentSiteUrl: () => 'https://nuxt.com'
}))
vi.mock('nuxt/server', async importOriginal => ({
  ...await importOriginal<typeof import('nuxt/server')>(),
  matchRouteRules: (path: string) => ({ redirect: RULES[path.toLowerCase()] })
}))

vi.stubGlobal('createError', createError)
vi.stubGlobal('defineMcpTool', <T>(definition: T) => definition)
vi.stubGlobal('useEvent', () => ({}))
vi.stubGlobal('useRuntimeConfig', () => ({ github: { token: '' } }))
vi.stubGlobal('fetchRawReleases', fetchRawReleasesMock)
vi.stubGlobal('fetchRepoReleases', fetchRepoReleasesMock)
vi.stubGlobal('$fetch', fetchMock)
vi.stubGlobal('fetchModules', fetchModulesMock)
vi.stubGlobal('listInstancePages', listInstancePagesMock)

afterAll(() => vi.unstubAllGlobals())
beforeEach(() => {
  getAgentDocumentMock.mockReset()
  fetchRawReleasesMock.mockReset()
  fetchRepoReleasesMock.mockReset()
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
const getDocPage = (await import('../../server/mcp/tools/docs/get-documentation-page')).default as unknown as Tool
const listDocPages = (await import('../../server/mcp/tools/docs/list-documentation-pages')).default as unknown as Tool
const getChangelog = (await import('../../server/mcp/tools/changelog/get-changelog')).default as unknown as Tool
const getBlogPost = (await import('../../server/mcp/tools/blog/get-blog-post')).default as unknown as Tool
const listModules = (await import('../../server/mcp/tools/modules/list-modules')).default as unknown as Tool
const getModule = (await import('../../server/mcp/tools/modules/get-module')).default as unknown as Tool
const diagnoseError = (await import('../../server/mcp/tools/errors/diagnose-nuxt-error')).default as unknown as Tool
const auditProject = (await import('../../server/mcp/tools/project/audit-nuxt-project')).default as unknown as Tool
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
  it('accepts bare provider slugs and cloudflare-pages alias', async () => {
    getAgentDocumentMock.mockImplementation(async (_event: unknown, path: string) =>
      path === '/deploy/cloudflare' ? { markdown: '# Cloudflare', canonicalUrl: 'https://nuxt.com/deploy/cloudflare' } : undefined
    )

    await expect(getDeployProvider.handler({ path: 'cloudflare' })).resolves.toBe('# Cloudflare')
    await expect(getDeployProvider.handler({ path: '/deploy/cloudflare-pages' })).resolves.toBe('# Cloudflare')
  })
})

describe('get-documentation-page', () => {
  it('resolves common wrong paths, extracts h3/badge sections, and hints on 404s', async () => {
    const upgradeDoc = [
      '# Upgrade',
      '> Upgrading Nuxt.',
      '## Breaking Changes :badge[+4.7]{color="primary"}',
      'Top-level summary.',
      '### Migration to Nitro v3',
      'Set `nitroLegacy: false`.',
      '## Next Steps',
      'Done.'
    ].join('\n')

    getAgentDocumentMock.mockImplementation(async (_event: unknown, path: string) => {
      if (path === '/docs/4.x/getting-started/error-handling') return { markdown: '# Errors', canonicalUrl: `https://nuxt.com${path}` }
      if (path === '/docs/4.x/errors/e1001') return { markdown: '# NUXT_E1001', canonicalUrl: `https://nuxt.com${path}` }
      if (path === '/modules/image') return { markdown: '# Nuxt Image', canonicalUrl: `https://nuxt.com${path}` }
      if (path === '/docs/4.x/getting-started/upgrade') return { markdown: upgradeDoc, canonicalUrl: `https://nuxt.com${path}` }
      return undefined
    })

    await expect(getDocPage.handler({ path: '/docs/4.x/guide/going-further/errors' })).resolves.toBe('# Errors')
    await expect(getDocPage.handler({ path: '/e/NUXT_E1001' })).resolves.toBe('# NUXT_E1001')
    await expect(getDocPage.handler({ path: '/modules/image/installation' })).resolves.toBe('# Nuxt Image')

    const h3 = await getDocPage.handler({ path: '/docs/4.x/getting-started/upgrade', sections: ['Migration to Nitro v3'] }) as string
    expect(h3).toContain('Set `nitroLegacy: false`.')
    expect(h3).not.toContain('## Next Steps')

    const badgeH2 = await getDocPage.handler({ path: '/docs/4.x/getting-started/upgrade', sections: ['Breaking Changes'] }) as string
    expect(badgeH2).toContain('Top-level summary.')

    const missedSection = await getDocPage.handler({ path: '/docs/4.x/getting-started/upgrade', sections: ['Nonexistent'] }) as string
    expect(missedSection).toContain('Available sections: Breaking Changes, Next Steps')

    await expect(getDocPage.handler({ path: '/modules/test-utils' })).rejects.toMatchObject({
      statusCode: 404,
      message: expect.stringContaining('get-module({ slug: "test-utils" })')
    })
    await expect(getDocPage.handler({ path: '/docs/4.x/api/components/form-field' })).rejects.toMatchObject({
      statusCode: 404,
      message: expect.stringContaining('https://ui.nuxt.com/mcp')
    })
    await expect(getDocPage.handler({ path: '/docs/4.x/errors/e8006' })).rejects.toMatchObject({
      statusCode: 404,
      message: expect.stringContaining('diagnose-nuxt-error')
    })
  })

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

  it('filters releases by from/to semver range and keeps output compact', async () => {
    fetchRawReleasesMock.mockResolvedValue([
      { repo: 'nuxt/nuxt', tag: 'v4.7.1', title: 'v4.7.1', date: '2026-12-10', url: 'https://github.com/nuxt/nuxt/releases/tag/v4.7.1', markdown: '## Highlights\n- Fix routeRules\n## Contributors\n@someone' },
      { repo: 'nuxt/nuxt', tag: 'v4.6.4', title: 'v4.6.4', date: '2026-11-20', url: 'https://github.com/nuxt/nuxt/releases/tag/v4.6.4', markdown: '## Security\n- Patch' },
      { repo: 'nuxt/nuxt', tag: 'v4.5.2', title: 'v4.5.2', date: '2026-10-01', url: 'https://github.com/nuxt/nuxt/releases/tag/v4.5.2', markdown: 'Old release' }
    ])

    const res = await getChangelog.handler({ repo: 'nuxt/nuxt', from: '4.5.2', to: '4.7.1', limit: 10 }) as Array<{ tag: string, markdown: string }>
    expect(res.map(r => r.tag)).toEqual(['v4.7.1', 'v4.6.4'])
    expect(res[0]!.markdown).toContain('Fix routeRules')
    expect(res[0]!.markdown).not.toContain('@someone')
  })

  it('loads deeper repo release history when a version range extends beyond the newest 30 releases', async () => {
    const page30 = Array.from({ length: 30 }, (_, idx) => ({
      repo: 'nuxt/nuxt',
      tag: `v4.7.${30 - idx}`,
      title: `v4.7.${30 - idx}`,
      date: '2026-12-01',
      url: `https://github.com/nuxt/nuxt/releases/tag/v4.7.${30 - idx}`,
      markdown: 'Recent patch'
    }))
    fetchRawReleasesMock.mockResolvedValue(page30)
    fetchRepoReleasesMock.mockResolvedValue([
      ...page30,
      { repo: 'nuxt/nuxt', tag: 'v4.2.0', title: 'v4.2.0', date: '2025-11-01', url: 'https://github.com/nuxt/nuxt/releases/tag/v4.2.0', markdown: 'Older minor' },
      { repo: 'nuxt/nuxt', tag: 'v4.1.0', title: 'v4.1.0', date: '2025-09-01', url: 'https://github.com/nuxt/nuxt/releases/tag/v4.1.0', markdown: 'Base minor' }
    ])

    const res = await getChangelog.handler({ repo: 'nuxt/nuxt', from: '4.1.0', to: '4.2.0', limit: 10 }) as Array<{ tag: string }>
    expect(fetchRepoReleasesMock).toHaveBeenCalledWith('nuxt/nuxt')
    expect(res.map(r => r.tag)).toEqual(['v4.2.0'])

    // When history still does not reach the requested range, the 404 reports the loaded window
    fetchRepoReleasesMock.mockResolvedValueOnce(undefined)
    await expect(getChangelog.handler({ repo: 'nuxt/nuxt', from: '3.0.0', to: '3.5.0', limit: 10 })).rejects.toMatchObject({
      statusCode: 404,
      message: expect.stringContaining('v4.7.1')
    })
  })
})

describe('list-documentation-pages', () => {
  it('falls back to partial token matches instead of returning an empty array on multi-word queries', async () => {
    listInstancePagesMock.mockImplementation(async (key: string) => {
      if (key === 'docs:4.x') {
        return [
          { title: 'Error Handling', path: '/docs/4.x/getting-started/error-handling', description: 'Catch and handle errors in Nuxt' },
          { title: 'State Management', path: '/docs/4.x/getting-started/state-management', description: 'Shared state' }
        ]
      }
      return []
    })

    const res = await listDocPages.handler({ version: '4.x', search: 'reactive watchers and error handling' }) as Array<{ path: string }>
    expect(res[0]?.path).toBe('/docs/4.x/getting-started/error-handling')
  })

  it('ranks title and path matches ahead of description-only matches on equal hit counts', async () => {
    listInstancePagesMock.mockImplementation(async (key: string) => {
      if (key === 'docs:4.x') {
        return [
          { title: '<NuxtTime>', path: '/docs/4.x/api/components/nuxt-time', description: 'Renders server time consistently' },
          { title: 'Server Engine', path: '/docs/4.x/guide/concepts/server-engine', description: 'Nitro server architecture' }
        ]
      }
      return []
    })

    const res = await listDocPages.handler({ version: '4.x', search: 'how to configure server middleware' }) as Array<{ path: string }>
    expect(res[0]?.path).toBe('/docs/4.x/guide/concepts/server-engine')
  })
})

describe('list-modules and get-module', () => {
  const sampleModules = [
    {
      name: 'fonts',
      npm: '@nuxt/fonts',
      type: 'official',
      description: 'Add custom web fonts with performance in mind.',
      category: 'Icons & Fonts',
      compatibility: { nuxt: '>=3.0.0' },
      providers: [{ name: 'google', label: 'Google Fonts' }],
      stats: { version: '1.2.2', downloads: 500_000, stars: 1500, publishedAt: 2, createdAt: 1 },
      website: 'https://nuxt.com/modules/fonts',
      repo: 'nuxt/fonts'
    },
    {
      name: 'ui',
      npm: '@nuxt/ui',
      type: 'official',
      description: 'UI library for Nuxt',
      category: 'UI Frameworks',
      mcp: 'https://ui.nuxt.com/mcp',
      compatibility: { nuxt: '>=4.0.0' },
      stats: { version: '4.13.2', downloads: 1_000_000, stars: 5000, publishedAt: 3, createdAt: 1 },
      website: 'https://ui.nuxt.com',
      repo: 'nuxt/ui'
    },
    {
      name: 'legacy-only',
      npm: 'nuxt-legacy-only',
      type: 'community',
      description: 'Nuxt 2 legacy plugin',
      category: 'Utilities',
      compatibility: { nuxt: '^2.0.0' },
      stats: { version: '1.0.0', downloads: 100, stars: 5, publishedAt: 1, createdAt: 1 },
      website: '',
      repo: 'example/legacy'
    }
  ]

  it('matches multi-word queries across providers, filters by compatibility, and surfaces health and mcp URLs', async () => {
    fetchMock.mockImplementation(async (url: string) => {
      if (url === '/api/v1/modules') return { modules: sampleModules, stats: {} }
      if (url === '/api/v1/modules/health') return { fonts: { score: 92, status: 'optimal', color: '#22c55e' }, ui: { score: 95, status: 'optimal', color: '#22c55e' } }
      return undefined
    })

    const fonts = await listModules.handler({ search: 'google fonts', compatibility: '4.x' }) as { modules: Array<Record<string, unknown>>, total: number }
    expect(fonts.total).toBe(1)
    expect(fonts.modules[0]).toMatchObject({
      name: 'fonts',
      npm: '@nuxt/fonts',
      compatibility: '>=3.0.0',
      health: { score: 92, status: 'optimal' },
      docsPath: '/modules/fonts'
    })

    const v4 = await listModules.handler({ compatibility: '4.x' }) as { modules: Array<{ name: string, mcp?: string }> }
    expect(v4.modules.map(m => m.name)).toEqual(['ui', 'fonts'])
    expect(v4.modules[0]?.mcp).toBe('https://ui.nuxt.com/mcp')
  })

  it('resolves superseded @nuxtjs/google-fonts to @nuxt/fonts and suggests closest matches on 404', async () => {
    fetchModulesMock.mockResolvedValue(sampleModules)
    fetchMock.mockImplementation(async (url: string) => {
      if (url === '/api/v1/modules/fonts') return sampleModules[0]
      if (url === '/api/v1/modules/health') return { fonts: { score: 92, status: 'optimal', color: '#22c55e' } }
      throw createError({ statusCode: 404, message: 'Not Found' })
    })

    const resolved = await getModule.handler({ slug: '@nuxtjs/google-fonts' }) as Record<string, unknown>
    expect(resolved).toMatchObject({
      name: 'fonts',
      npm: '@nuxt/fonts',
      note: expect.stringContaining('@nuxt/fonts'),
      docsPath: '/modules/fonts',
      health: { score: 92, status: 'optimal' }
    })

    await expect(getModule.handler({ slug: 'ui-unknown' })).rejects.toMatchObject({
      statusCode: 404,
      message: expect.stringContaining('ui (@nuxt/ui)')
    })

    fetchMock.mockClear()
    await expect(getModule.handler({ slug: '..' })).rejects.toMatchObject({ statusCode: 404 })
    expect(fetchMock).not.toHaveBeenCalled()
  })
})

describe('get-blog-post', () => {
  it('aliases /blog/nuxt3 and accepts bare slugs', async () => {
    getAgentDocumentMock.mockImplementation(async (_event: unknown, path: string) =>
      path === '/blog/v3' ? { markdown: '# Nuxt 3', canonicalUrl: 'https://nuxt.com/blog/v3' } : undefined
    )

    await expect(getBlogPost.handler({ path: '/blog/nuxt3' })).resolves.toBe('# Nuxt 3')
    await expect(getBlogPost.handler({ path: 'v3' })).resolves.toBe('# Nuxt 3')
  })
})

describe('diagnose-nuxt-error', () => {
  it('resolves Nostics error docs and queries GitHub with repeated org qualifiers', async () => {
    getAgentDocumentMock.mockImplementation(async (_event: unknown, path: string) =>
      path === '/docs/4.x/errors/e1001' ? { markdown: '# NUXT_E1001\nUse runWithContext.', canonicalUrl: `https://nuxt.com${path}` } : undefined
    )
    fetchMock.mockResolvedValue({
      total_count: 1,
      items: [{
        title: 'Build fails with Vite 8.4 (unctx)',
        number: 37335,
        state: 'open',
        html_url: 'https://github.com/nuxt/nuxt/issues/37335',
        created_at: new Date().toISOString(),
        body: 'INVALID_EXTERNAL_ID unctx',
        comments: 3,
        labels: [{ name: 'bug' }],
        repository_url: 'https://api.github.com/repos/nuxt/nuxt'
      }]
    })

    const res = await diagnoseError.handler({ query: 'NUXT_E1001' }) as {
      errorDoc?: { code: string, path: string }
      githubIssues?: { issues?: Array<{ number: number }> }
    }
    expect(res.errorDoc).toMatchObject({ code: 'NUXT_E1001', path: '/docs/4.x/errors/e1001' })
    expect(res.githubIssues?.issues?.[0]?.number).toBe(37335)

    const calledUrl = decodeURIComponent(String(fetchMock.mock.calls[0]?.[0]))
    expect(calledUrl).toContain('org:nuxt org:nuxt-modules org:nuxt-content')
    expect(calledUrl).not.toContain(' OR ')
  })
})

describe('audit-nuxt-project', () => {
  it('audits modules, separates stale/older installed versions, detects config hazards, and lists federated MCPs', async () => {
    fetchMock.mockImplementation(async (url: string) => {
      if (url === '/api/v1/modules?version=all') {
        return {
          modules: [
            { name: 'ui', npm: '@nuxt/ui', compatibility: { nuxt: '>=4.0.0' }, stats: { version: '4.11.2' }, mcp: 'https://ui.nuxt.com/mcp' },
            { name: 'i18n', npm: '@nuxtjs/i18n', compatibility: { nuxt: '>=3.0.0' }, stats: { version: '9.5.3' } },
            { name: 'sentry', npm: '@sentry/nuxt', compatibility: { nuxt: '^3.0.0' }, stats: { version: '9.1.0' } },
            { name: 'old-mod', npm: 'nuxt-old-mod', compatibility: { nuxt: '^2.0.0' }, stats: { version: '1.2.0' } }
          ]
        }
      }
      return {
        'ui': { score: 95, status: 'optimal', color: '#22c55e' },
        'i18n': { score: 90, status: 'optimal', color: '#22c55e' },
        'sentry': { score: 83, status: 'stable', color: '#84cc16' },
        'old-mod': { score: 30, status: 'critical', color: '#ef4444' }
      }
    })

    const res = await auditProject.handler({
      dependencies: {
        'nuxt': '^4.6.4',
        '@nuxt/ui': '^4.11.0',
        '@nuxtjs/i18n': '^7.3.1',
        '@sentry/nuxt': '^9.0.0',
        'nuxt-old-mod': '^1.0.0',
        '@nuxtjs/google-fonts': '^3.2.0'
      },
      nuxtConfig: `export default defineNuxtConfig({
        nitroLegacy: false,
        routeRules: { '/api/*/items/**': { cache: { maxAge: 60 } } },
        vite: { build: { rollupOptions: { output: { manualChunks: { vendor: ['vue'] } } } } }
      })`,
      target: 'nitro-v3'
    }) as {
      summary: Record<string, number | string | null>
      modules: Array<{ npm: string, status: string, note?: string }>
      configHazards?: Array<{ code: string }>
      recommendedMcps?: Array<{ npm: string, mcp: string }>
    }

    expect(res.summary).toMatchObject({
      compatible: 1,
      verifyCompat: 2,
      incompatible: 1,
      deprecated: 1
    })
    expect(res.modules.find(m => m.npm === '@nuxt/ui')?.status).toBe('compatible')
    expect(res.modules.find(m => m.npm === '@nuxtjs/i18n')).toMatchObject({
      status: 'verify-compat',
      note: expect.stringContaining('9.5.3')
    })
    expect(res.modules.find(m => m.npm === '@sentry/nuxt')?.status).toBe('verify-compat')
    expect(res.modules.find(m => m.npm === 'nuxt-old-mod')?.status).toBe('incompatible')
    expect(res.modules.find(m => m.npm === '@nuxtjs/google-fonts')?.status).toBe('deprecated')
    expect(res.configHazards?.map(h => h.code)).toEqual(expect.arrayContaining([
      'NUXT_B5001',
      'NITRO_V3_MISSING_DEP',
      'NUXT_B4029',
      'VITE8_ROLLUP_OPTIONS',
      'VITE8_MANUAL_CHUNKS'
    ]))
    expect(res.recommendedMcps).toEqual([{ npm: '@nuxt/ui', mcp: 'https://ui.nuxt.com/mcp' }])
  })

  it('scopes experimental and routeRules checks to their own object blocks, including regex literals with quotes', async () => {
    fetchModulesMock.mockResolvedValue([])
    fetchMock.mockResolvedValue({})

    const res = await auditProject.handler({
      dependencies: { nuxt: '^4.7.1', nitro: '^3.0.0' },
      nuxtConfig: `export default defineNuxtConfig({
        compatibilityDate: '2026-01-14',
        experimental: {},
        nitroLegacy: false,
        routeRules: { '/ok': { headers: { 'x-marker': /"/.source } } },
        appConfig: { examplePaths: { '/api/*/items/**': true } }
      })`,
      target: 'nitro-v3'
    }) as { configHazards?: Array<{ code: string }> }

    expect(res.configHazards).toBeUndefined()

    const withComments = await auditProject.handler({
      dependencies: { nuxt: '^4.7.1', nitro: '^3.0.0' },
      nuxtConfig: `export default defineNuxtConfig({
        compatibilityDate: '2026-01-14',
        experimental: { /* } */ nitroLegacy: false },
        routeRules: { /* } */ '/api/*/items/**': {} }
      })`,
      target: 'nitro-v3'
    }) as { configHazards?: Array<{ code: string }> }

    expect(withComments.configHazards?.map(h => h.code)).toEqual(expect.arrayContaining([
      'NITRO_LEGACY_NESTED',
      'NUXT_B4029'
    ]))

    const commentedAndNested = await auditProject.handler({
      dependencies: { nuxt: '^4.7.1' },
      nuxtConfig: `export default defineNuxtConfig({
        compatibilityDate: '2026-01-14',
        /* nitroLegacy: false */
        appConfig: { note: 'rollupOptions: true', hint: 'devSourcemap: true' },
        routeRules: { '/ok': { headers: { '/api/*/items/**': 'x' } } }
      })`,
      target: '4.x'
    }) as { configHazards?: Array<{ code: string }> }

    expect(commentedAndNested.configHazards).toBeUndefined()
  })

  it('treats stats.version 0.0.0 sentinel as unknown instead of a latest version mismatch', async () => {
    fetchMock.mockImplementation(async (url: string) => {
      if (url === '/api/v1/modules?version=all') {
        return {
          modules: [{ name: 'ui', npm: '@nuxt/ui', compatibility: { nuxt: '>=4.0.0' }, stats: { version: '0.0.0' } }]
        }
      }
      return {}
    })

    const res = await auditProject.handler({
      dependencies: { '@nuxt/ui': '^4.11.0' },
      target: '4.x'
    }) as { modules: Array<{ npm: string, status: string, latestVersion?: string, note?: string }> }

    expect(res.modules[0]).toMatchObject({ npm: '@nuxt/ui', status: 'verify-compat' })
    expect(res.modules[0]?.latestVersion).toBeUndefined()
    expect(res.modules[0]?.note).not.toContain('0.0.0')
  })
})

describe('CodeRabbit edge-case regressions', () => {
  it('rejects malformed get-changelog version bounds with 400', async () => {
    await expect(getChangelog.handler({ repo: 'nuxt/nuxt', from: '4.5', limit: 5 })).rejects.toMatchObject({ statusCode: 400 })
    await expect(getChangelog.handler({ repo: 'nuxt/nuxt', from: '4.5.2garbage', limit: 5 })).rejects.toMatchObject({ statusCode: 400 })
    await expect(getChangelog.handler({ repo: 'nuxt/nuxt', to: '4.5.2.1', limit: 5 })).rejects.toMatchObject({ statusCode: 400 })
    await expect(getChangelog.handler({ repo: 'nuxt/nuxt', to: 'not-semver', limit: 5 })).rejects.toMatchObject({ statusCode: 400 })
  })

  it('leaves list-documentation-pages unfiltered on whitespace-only search', async () => {
    listInstancePagesMock.mockImplementation(async (key: string) =>
      key === 'docs:4.x' ? [{ title: 'Intro', path: '/docs/4.x/intro', description: 'Welcome' }] : []
    )

    const res = await listDocPages.handler({ version: '4.x', search: '   ' }) as Array<{ path: string }>
    expect(res.map(p => p.path)).toEqual(['/docs/4.x/intro'])
  })

  it('extracts leading h3 without duplicating preamble and prefers exact h3 over substring h2', async () => {
    const { extractFlexibleSections } = await import('../../server/utils/mcp-sections')

    const leadingH3 = '# Blog\n\n### First\n\nBody one.\n\n### Second\n\nBody two.'
    const res1 = extractFlexibleSections(leadingH3, ['First'])
    expect(res1.matched).toBe(true)
    expect(res1.markdown.match(/### First/g)).toHaveLength(1)
    expect(res1.markdown).not.toContain('Body two')

    const nestedH3 = '# Guide\n\n## asyncData vs Fetch\n\nIntro.\n\n### asyncData\n\nOnly asyncData.\n\n### New Fetch\n\nOther.'
    const res2 = extractFlexibleSections(nestedH3, ['asyncData'])
    expect(res2.matched).toBe(true)
    expect(res2.markdown).toContain('Only asyncData.')
    expect(res2.markdown).not.toContain('Other.')
  })
})

describe('security hardening regressions', () => {
  it('enforces is:public, neutralizes injected GitHub qualifiers/booleans, and filters out-of-scope repos', async () => {
    const { searchGitHubIssues, sanitizeGitHubQuery } = await import('../../layers/nuxi/server/utils/search-github-issues')

    expect(sanitizeGitHubQuery('org:private-org repo:other/secret -is:public (foo) OR bar')).toBe('org private-org repo other/secret is public foo or bar')
    expect(sanitizeGitHubQuery('TypeError: Cannot read nuxt-icon')).toBe('TypeError Cannot read nuxt-icon')

    fetchMock.mockResolvedValueOnce({
      total_count: 2,
      items: [
        {
          title: 'Public Nuxt bug',
          number: 1,
          state: 'open',
          html_url: 'https://github.com/nuxt/nuxt/issues/1',
          created_at: new Date().toISOString(),
          body: 'details',
          comments: 0,
          labels: [],
          repository_url: 'https://api.github.com/repos/nuxt/nuxt'
        },
        {
          title: 'Out-of-scope issue',
          number: 2,
          state: 'open',
          html_url: 'https://github.com/other-org/secret/issues/2',
          created_at: new Date().toISOString(),
          body: 'secret',
          comments: 0,
          labels: [],
          repository_url: 'https://api.github.com/repos/other-org/secret'
        }
      ]
    })

    const res = await searchGitHubIssues({ query: 'org:other-org is:private OR token', limit: 5 })
    const calledUrl = String(fetchMock.mock.calls.at(-1)?.[0] ?? '')
    const decodedQ = decodeURIComponent(new URL(calledUrl).searchParams.get('q') ?? '')
    expect(decodedQ).toContain('is:issue is:public')
    expect(decodedQ).toContain('org:nuxt org:nuxt-modules org:nuxt-content')
    expect(decodedQ).not.toContain('org:other-org')
    expect(decodedQ).not.toContain('is:private')
    expect(decodedQ).not.toMatch(/\bOR\b/)
    expect('issues' in res ? res.issues?.map(i => i.repo) : []).toEqual(['nuxt/nuxt'])

    const badRepo = await searchGitHubIssues({ query: 'bug', repo: 'nuxt/nuxt is:private' })
    expect('error' in badRepo ? badRepo.error : '').toContain('Invalid repository')
  })

  it('ignores Object.prototype keys in audit-nuxt-project dependencies', async () => {
    fetchModulesMock.mockResolvedValue([])
    fetchMock.mockResolvedValue({})

    const res = await auditProject.handler({
      dependencies: { constructor: '1.0.0', toString: '1.0.0' },
      target: '4.x'
    }) as { modules: unknown[] }

    expect(res.modules).toEqual([])
  })

  it('rejects out-of-scope and traversal paths on get-blog-post and get-deploy-provider', async () => {
    await expect(getBlogPost.handler({ path: '/docs/4.x/getting-started/introduction' })).rejects.toMatchObject({ statusCode: 404 })
    await expect(getBlogPost.handler({ path: '/blog/../secret' })).rejects.toMatchObject({ statusCode: 404 })
    await expect(getDeployProvider.handler({ path: '/blog/v4' })).rejects.toMatchObject({ statusCode: 404 })
    await expect(getDeployProvider.handler({ path: '/deploy/../secret' })).rejects.toMatchObject({ statusCode: 404 })
    expect(getAgentDocumentMock).not.toHaveBeenCalled()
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
