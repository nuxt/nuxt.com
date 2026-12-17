import { describe, expect, it, vi } from 'vitest'

/**
 * `impactedInstances`/`changesForSource` live in `server/utils/content/`, where Nitro auto-imports
 * `instanceSource`. Vitest has no auto-imports, so the module is loaded with that binding stubbed
 * on `globalThis` — the same shape `instances.ts` exports.
 */
const instanceSource = (key: string) => {
  if (key === 'site') {
    return { name: 'site', source: { repo: 'nuxt/nuxt.com', branch: 'main', contentDir: 'content', prefix: '/' } }
  }
  if (key === 'examples') {
    return { name: 'examples', source: { repo: 'nuxt/examples', branch: 'main', contentDir: '.docs/', prefix: '/docs/examples' } }
  }
  if (key.startsWith('cli:')) {
    const version = key.slice('cli:'.length)
    return {
      name: 'cli',
      source: {
        // 3.x and 4.x both pin the released CLI; 5.x follows `main`.
        repo: 'nuxt/cli',
        branch: version === '5.x' ? 'main' : '3.x',
        contentDir: 'docs',
        prefix: `/docs/${version}/api/commands`
      }
    }
  }

  const version = key.slice('docs:'.length)
  return {
    name: 'docs',
    source: {
      repo: 'nuxt/nuxt',
      branch: version === '5.x' ? 'main' : version,
      contentDir: 'docs',
      prefix: `/docs/${version}`
    }
  }
}

vi.stubGlobal('instanceSource', instanceSource)

const {
  changesForSource,
  findNewlyPublishedBlogPosts,
  impactedInstances,
  isCommitSha,
  isZeroSha,
  payloadUrlForPage
} = await import('../../server/utils/content/webhook')

describe('impactedInstances', () => {
  it('maps each content repo/branch to the instances reading it', () => {
    expect(impactedInstances('nuxt/nuxt.com', 'main')).toEqual(['site'])
    expect(impactedInstances('nuxt/examples', 'main')).toEqual(['examples'])
    expect(impactedInstances('nuxt/nuxt', '2.x')).toEqual(['docs:2.x'])
    expect(impactedInstances('nuxt/nuxt', '4.x')).toEqual(['docs:4.x'])
    expect(impactedInstances('nuxt/nuxt', 'main')).toEqual(['docs:5.x'])
  })

  it('fans a `nuxt/cli` push out to every version pinning that ref', () => {
    // The regression this guards: 3.x and 4.x share the released CLI, so one push has to purge both.
    expect(impactedInstances('nuxt/cli', '3.x')).toEqual(['cli:3.x', 'cli:4.x'])
    expect(impactedInstances('nuxt/cli', 'main')).toEqual(['cli:5.x'])
  })

  it('ignores refs no source reads', () => {
    expect(impactedInstances('nuxt/nuxt', 'some-feature-branch')).toEqual([])
    expect(impactedInstances('nuxt/ui', 'main')).toEqual([])
  })
})

describe('changesForSource', () => {
  it('returns manifest keys, letting comark own file → URL resolution', () => {
    const changes = changesForSource('docs', 'docs', [
      { added: ['docs/1.getting-started/01.introduction.md'], modified: ['docs/4.api/1.components/1.client-only.md'] }
    ])

    expect(changes.upserted).toEqual([
      'docs/1.getting-started/01.introduction.md',
      'docs/4.api/1.components/1.client-only.md'
    ])
    expect(changes.removed).toEqual([])
    expect(changes.navTouched).toBe(false)
  })

  it('keys a cli push under the `cli` source, not the repo directory', () => {
    // Both sources read a directory called `docs`; only the source name disambiguates them.
    expect(changesForSource('cli', 'docs', [{ modified: ['docs/dev.md'] }]).upserted).toEqual(['cli/dev.md'])
  })

  it('ignores files outside the content directory and non-content extensions', () => {
    const changes = changesForSource('docs', 'docs', [
      { modified: ['packages/nuxt/src/index.ts', 'README.md', 'docs/image.png'] }
    ])

    expect(changes).toEqual({ upserted: [], removed: [], navTouched: false })
  })

  it('flags navigation config separately from pages', () => {
    const changes = changesForSource('docs', 'docs', [{ modified: ['docs/3.guide/.navigation.yml'] }])

    expect(changes.navTouched).toBe(true)
    expect(changes.upserted).toEqual([])
  })

  it('collapses a file touched across several commits of one push', () => {
    const changes = changesForSource('docs', 'docs', [
      { added: ['docs/2.guide/new.md'] },
      { modified: ['docs/2.guide/new.md'] }
    ])

    expect(changes.upserted).toEqual(['docs/2.guide/new.md'])
  })

  it('treats a removed-then-re-added path as an upsert', () => {
    const changes = changesForSource('docs', 'docs', [
      { removed: ['docs/2.guide/moved.md'] },
      { added: ['docs/2.guide/moved.md'] }
    ])

    expect(changes.upserted).toEqual(['docs/2.guide/moved.md'])
    expect(changes.removed).toEqual([])
  })

  it('reports removals, whose URLs only the previous manifest knows', () => {
    const changes = changesForSource('docs', 'docs', [{ removed: ['docs/2.guide/gone.md'] }])

    expect(changes.removed).toEqual(['docs/2.guide/gone.md'])
    expect(changes.upserted).toEqual([])
  })
})

describe('payloadUrlForPage', () => {
  it('matches the URL Nuxt requests on client-side navigation', () => {
    // `experimental.payloadExtraction` is on, so this is a second ISR entry per page. If the shape
    // drifts from Nuxt's, purges silently miss it and in-app navigation serves stale content.
    expect(payloadUrlForPage('/docs/4.x/getting-started/introduction', 'abc123'))
      .toBe('/docs/4.x/getting-started/introduction/_payload.json?_b=abc123')
    expect(payloadUrlForPage('/', 'abc123')).toBe('/_payload.json?_b=abc123')
  })

  it('omits the build id when there is none', () => {
    expect(payloadUrlForPage('/blog/v4', '')).toBe('/blog/v4/_payload.json')
  })
})

describe('commit SHA helpers and newly published blog detection', () => {
  it('distinguishes real 40-char commit SHAs from GitHub zero SHA and missing values', () => {
    expect(isCommitSha('a1b2c3d4e5f6a1b2c3d4e5f6a1b2c3d4e5f6a1b2')).toBe(true)
    expect(isCommitSha('0000000000000000000000000000000000000000')).toBe(false)
    expect(isCommitSha('main')).toBe(false)
    expect(isCommitSha(undefined)).toBe(false)
    expect(isZeroSha('0000000000000000000000000000000000000000')).toBe(true)
    expect(isZeroSha('a1b2c3d4e5f6a1b2c3d4e5f6a1b2c3d4e5f6a1b2')).toBe(false)
  })

  it('detects brand-new public blog posts and draft-to-public transitions while skipping edits and drafts', () => {
    const file = (path: string, data: Record<string, unknown>) => ({
      path,
      data,
      meta: { key: `site${path}.md`, kind: 'document' as const }
    }) as never

    const before = {
      '/blog/existing': file('/blog/existing', { title: 'Existing', draft: false }),
      '/blog/was-draft': file('/blog/was-draft', { title: 'Draft', draft: true })
    }
    const after = {
      '/blog/existing': file('/blog/existing', { title: 'Existing (edited)', draft: false }),
      '/blog/was-draft': file('/blog/was-draft', { title: 'Now Public', draft: false }),
      '/blog/brand-new': file('/blog/brand-new', { title: 'Nuxt 5.0', category: 'Release' }),
      '/blog/still-draft': file('/blog/still-draft', { title: 'WIP', draft: true }),
      '/docs/4.x/guide': file('/docs/4.x/guide', { title: 'Guide' })
    }

    const published = findNewlyPublishedBlogPosts(
      ['/blog/existing', '/blog/was-draft', '/blog/brand-new', '/blog/still-draft', '/docs/4.x/guide'],
      before,
      after
    )

    expect(published.map(p => p.path)).toEqual(['/blog/was-draft', '/blog/brand-new'])
  })
})
