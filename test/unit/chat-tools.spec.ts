import type { DynamicToolUIPart, ToolUIPart } from 'ai'
import { afterEach, describe, expect, it, vi } from 'vitest'
import {
  getModuleCards,
  getTemplates,
  getToolIcon,
  getToolState,
  getToolReferences,
  getToolPresentation,
  hasToolOutput,
  getToolSuffix,
  getToolText,
  isConnectionSearchTool,
  isModuleListTool,
  normalizeToolName,
  nuxterCardProps,
  playgroundCardProps,
  type ToolPart
} from '../../layers/nuxi/app/composables/useChatTools'

/** Connection tools reach the UI as dynamic parts, qualified `<connection>__<tool>`. */
function dynamicTool(toolName: string, output?: unknown): ToolPart {
  return {
    type: 'dynamic-tool',
    toolName,
    toolCallId: 'call_1',
    state: 'output-available',
    input: {},
    output
  } as DynamicToolUIPart
}

/** Tools declared in `agent/tools/` keep their name in the part type. */
function staticTool(toolName: string): ToolPart {
  return {
    type: `tool-${toolName}`,
    toolCallId: 'call_1',
    state: 'output-available',
    input: {},
    output: {}
  } as ToolUIPart
}

/** What an MCP tool returns before eve decodes it. */
function mcpTextOutput(payload: unknown) {
  return { content: [{ type: 'text', text: JSON.stringify(payload) }] }
}

describe('normalizeToolName', () => {
  it('strips the connection prefix eve qualifies tools with', () => {
    expect(normalizeToolName('nuxt-mcp__get-module')).toBe('get-module')
    expect(normalizeToolName('nuxt-mcp__list-modules')).toBe('list-modules')
    expect(normalizeToolName('admin-mcp__list-feedback')).toBe('list-feedback')
  })

  it('hyphenates connection tools that use underscores', () => {
    expect(normalizeToolName('vercel-mcp__create_observability_query')).toBe('create-observability-query')
  })

  it('leaves the discovery tool untouched', () => {
    expect(normalizeToolName('connection_search')).toBe('connection_search')
  })

  it('leaves local tools untouched, including those whose own name contains __', () => {
    expect(normalizeToolName('show_module')).toBe('show_module')
    expect(normalizeToolName('web_search')).toBe('web_search')
    expect(normalizeToolName('ai_gateway__report')).toBe('ai_gateway__report')
  })
})

describe('isConnectionSearchTool', () => {
  it('matches the discovery tool', () => {
    expect(isConnectionSearchTool(dynamicTool('connection_search'))).toBe(true)
  })

  it('does not match a connection tool', () => {
    expect(isConnectionSearchTool(dynamicTool('nuxt-mcp__get-module'))).toBe(false)
  })
})

describe('getToolText', () => {
  it('derives a verb from the tool segment, not the connection name', () => {
    expect(getToolText(dynamicTool('nuxt-mcp__get-documentation-page'))).toBe('Read documentation page')
    expect(getToolText(dynamicTool('nuxt-mcp__list-modules'))).toBe('Searched modules')
  })

  it('keeps working for local tools', () => {
    expect(getToolText(staticTool('show_module'))).toBe('Found module')
  })

  it('reads the Nuxters tools as a lookup and a search, with the username as suffix', () => {
    const get = { ...dynamicTool('nuxt-mcp__get-nuxter'), input: { username: 'danielroe', period: '2024' } } as ToolPart
    expect(getToolText(get)).toBe('Read nuxter')
    expect(getToolSuffix(get)).toBe('danielroe')
    expect(getToolText(dynamicTool('nuxt-mcp__list-nuxters'))).toBe('Searched nuxters')
    expect(getToolIcon(get)).toBe('i-lucide-award')
    expect(getToolIcon(dynamicTool('nuxt-mcp__list-nuxters'))).toBe('i-lucide-award')
  })
})

describe('getModuleCards', () => {
  it('reads a card from a qualified get-module call', () => {
    const part = dynamicTool('nuxt-mcp__get-module', mcpTextOutput({
      name: '@nuxt/ui',
      npm: '@nuxt/ui',
      description: 'UI library',
      stats: { downloads: 12, stars: 34 }
    }))

    expect(getModuleCards(part)).toEqual([{
      name: '@nuxt/ui',
      npm: '@nuxt/ui',
      description: 'UI library',
      icon: undefined,
      category: undefined,
      repo: undefined,
      website: undefined,
      downloads: 12,
      stars: 34
    }])
    expect(isModuleListTool(part)).toBe(true)
  })

  it('reads cards from a qualified list-modules call, decoded or not', () => {
    const modules = [{ name: 'auth-utils', downloads: 5, stars: 6 }]

    for (const output of [mcpTextOutput({ modules }), { modules }]) {
      const part = dynamicTool('nuxt-mcp__list-modules', output)
      expect(getModuleCards(part)).toHaveLength(1)
      expect(getModuleCards(part)[0]).toMatchObject({ name: 'auth-utils', downloads: 5, stars: 6 })
      expect(isModuleListTool(part)).toBe(true)
    }
  })

  it('ignores tools that carry no module payload', () => {
    expect(isModuleListTool(dynamicTool('nuxt-mcp__get-documentation-page', { title: 'Routing' }))).toBe(false)
    expect(getModuleCards(dynamicTool('nuxt-mcp__get-module', mcpTextOutput({ error: 'not found' })))).toEqual([])
  })
})

describe('nuxterCardProps', () => {
  const output = {
    username: 'harlan-zw',
    name: 'Harlan Wilton',
    period: '12m',
    periodPhrase: 'in the last 12 months',
    rank: 2,
    score: 3367,
    mergedPullRequests: 448,
    issues: 5,
    comments: 697,
    reactions: 629,
    maintainedModules: 10,
    contributedModules: 13,
    hackathons: ['Nuxtathon #1'],
    path: '/nuxters/harlan-zw?period=12m'
  }

  it('picks the card fields', () => {
    expect(nuxterCardProps(output)).toEqual({
      username: 'harlan-zw',
      name: 'Harlan Wilton',
      periodPhrase: 'in the last 12 months',
      rank: 2,
      score: 3367,
      mergedPullRequests: 448,
      issues: 5,
      comments: 697,
      reactions: 629,
      maintainedModules: 10,
      contributedModules: 13,
      hackathons: ['Nuxtathon #1'],
      path: '/nuxters/harlan-zw?period=12m'
    })
  })

  it('rejects an error, an unsafe username or a path outside /nuxters', () => {
    expect(nuxterCardProps({ error: 'No Nuxter found for "nope"' })).toBeNull()
    expect(nuxterCardProps({ ...output, username: '../admin' })).toBeNull()
    expect(nuxterCardProps({ ...output, path: 'https://evil.example/nuxters/x' })).toBeNull()
    expect(nuxterCardProps({ ...output, path: '/admin' })).toBeNull()
  })

  it('treats missing or invalid counts as zero', () => {
    const card = nuxterCardProps({ ...output, name: null, periodPhrase: null, issues: 'many', hackathons: 'x' })
    expect(card).toMatchObject({ name: undefined, periodPhrase: undefined, issues: 0, hackathons: [] })
  })
})

describe('tool activity', () => {
  it('does not expose preliminary output as a completed result', () => {
    const part = { ...dynamicTool('search_docs', { results: [] }), preliminary: true } as ToolPart
    expect(getToolState(part)).toBe('running')
    expect(hasToolOutput(part)).toBe(false)
    expect(getToolReferences(part)).toEqual([])
  })

  it('distinguishes a stopped call from a failed or denied call', () => {
    const part = { ...dynamicTool('search_docs'), state: 'output-error', errorText: 'Tool call cancelled' } as ToolPart
    expect(getToolState(part)).toBe('stopped')
    expect(getToolState({ ...part, errorText: 'Search failed' } as ToolPart)).toBe('error')
    expect(getToolState({ ...part, errorText: 'The provider cancelled the request' } as ToolPart)).toBe('error')
    expect(getToolState({ ...part, state: 'output-denied', approval: { id: 'approval', approved: false } } as ToolPart)).toBe('denied')
  })

  it('preserves source excerpts and omits unsafe source links', () => {
    const part = dynamicTool('search_docs', { results: [
      { title: 'Data Fetching', path: '/docs/4.x/getting-started/data-fetching', section: 'useFetch', content: 'Use useFetch for SSR data.' },
      { title: 'Unsafe', url: 'javascript:alert(1)' }
    ] })
    expect(getToolReferences(part)).toEqual([{
      title: 'Data Fetching', url: '/docs/4.x/getting-started/data-fetching', section: 'useFetch', content: 'Use useFetch for SSR data.'
    }])
  })

  it('counts only web sources available in the reader', () => {
    const part = dynamicTool('web_search', { sources: [
      { title: 'Nuxt', url: 'https://nuxt.com' },
      { title: 'Email', url: 'mailto:hello@nuxt.com' }
    ] })
    expect(getToolPresentation(part, false).suffix).toBe('1 source')
    expect(getToolReferences(part)).toHaveLength(1)
  })
})

describe('getTemplates', () => {
  it('passes valid source, template, and starter kind and drops unsafe values', () => {
    expect(getTemplates({
      templates: [
        { name: 'Docus', slug: 'docus', repo: 'nuxt-content/docus', source: 'gh:nuxt-content/docus/.starters/default' },
        { name: 'Content', slug: 'content', kind: 'starter', template: 'content', repo: 'nuxt/starter' },
        { name: 'Bad', slug: 'bad', kind: 'other', template: 'content; rm -rf /', source: 'gh:owner/../evil', repo: 'owner/repo' }
      ]
    })).toEqual([
      expect.objectContaining({ slug: 'docus', repo: 'nuxt-content/docus', source: 'gh:nuxt-content/docus/.starters/default', template: undefined, kind: undefined }),
      expect.objectContaining({ slug: 'content', repo: 'nuxt/starter', source: undefined, template: 'content', kind: 'starter' }),
      expect.objectContaining({ slug: 'bad', repo: 'owner/repo', source: undefined, template: undefined, kind: undefined })
    ])
  })
})

describe('playgroundCardProps & create_reproduction', () => {
  afterEach(() => {
    vi.unstubAllGlobals()
  })

  it('builds card props for custom play.nuxt.com reproductions without a repo', () => {
    const part = {
      ...staticTool('create_reproduction'),
      input: {
        title: 'Nuxt Fonts with Geist Mono',
        files: { 'nuxt.config.ts': 'export default defineNuxtConfig({})', 'app/app.vue': '<template>Hi</template>' },
        open: ['app/app.vue'],
        nuxt: 5,
        preview: '/demo'
      },
      output: {
        url: 'https://play.nuxt.com/#files=abc',
        title: 'Nuxt Fonts with Geist Mono',
        file: 'app/app.vue',
        nuxt: 5,
        preview: '/demo'
      }
    } as ToolPart

    expect(playgroundCardProps(part.output, part.input)).toEqual({
      url: 'https://play.nuxt.com/#files=abc',
      repo: undefined,
      title: 'Nuxt Fonts with Geist Mono',
      file: 'app/app.vue',
      dir: undefined,
      nuxt: 5,
      preview: '/demo'
    })
    expect(getToolPresentation(part, false)).toMatchObject({
      text: 'Playground ready',
      state: 'complete'
    })
  })

  it('unwraps MCP text payloads from nuxt-mcp__create-reproduction and derives metadata from input', () => {
    const part = {
      ...dynamicTool('nuxt-mcp__create-reproduction', mcpTextOutput({ url: 'https://play.nuxt.com/#files=xyz' })),
      input: {
        files: { 'app/pages/about.vue': '<template>About</template>' },
        nuxt: 5,
        preview: '/about'
      }
    } as ToolPart

    expect(playgroundCardProps(part.output, part.input)).toEqual({
      url: 'https://play.nuxt.com/#files=xyz',
      repo: undefined,
      title: undefined,
      file: 'app/pages/about.vue',
      dir: undefined,
      nuxt: 5,
      preview: '/about'
    })
    expect(getToolPresentation(part, false)).toMatchObject({
      text: 'Playground ready',
      state: 'complete'
    })
    expect(getToolIcon(part)).toBe('i-lucide-play')
  })

  it('keeps legacy open_playground StackBlitz cards working and rejects errors or unsafe URLs', () => {
    expect(playgroundCardProps({
      url: 'https://stackblitz.com/github/nuxt/starter/tree/main?file=app/app.vue',
      repo: 'nuxt/starter',
      title: 'Nuxt Starter',
      file: 'app/app.vue',
      dir: ''
    })).toEqual({
      url: 'https://stackblitz.com/github/nuxt/starter/tree/main?file=app/app.vue',
      repo: 'nuxt/starter',
      title: 'Nuxt Starter',
      file: 'app/app.vue',
      dir: undefined,
      nuxt: undefined,
      preview: undefined
    })

    expect(playgroundCardProps({ error: 'play.nuxt.com failed', url: 'https://play.nuxt.com/api/share' })).toBeNull()
    expect(playgroundCardProps(mcpTextOutput({ error: true, url: 'https://play.nuxt.com/api/share' }))).toBeNull()
    expect(playgroundCardProps({ url: 'javascript:alert(1)' })).toBeNull()
    expect(playgroundCardProps({ url: 'https://evil.example/phish' })).toBeNull()
    expect(playgroundCardProps({ url: 'http://play.nuxt.com/#files=123' })).toBeNull()
  })

  it('posts only play.nuxt.com share fields, picks fallback file in path order, and rejects error or off-origin responses', async () => {
    const fetchMock = vi.fn()
    vi.stubGlobal('fetch', fetchMock)

    const createReproduction = (await import('../../layers/nuxi/agent/tools/create_reproduction')).default
    const execute = createReproduction.execute as (input: Record<string, unknown>) => Promise<Record<string, unknown>>

    fetchMock.mockResolvedValueOnce(new Response(JSON.stringify({ url: 'https://play.nuxt.com/#files=123' }), { status: 200 }))
    const ok = await execute({
      title: 'Counter demo',
      files: { 'nuxt.config.ts': 'export default defineNuxtConfig({})', 'app/app.vue': '<template><button /></template>' },
      nuxt: 5,
      preview: '/counter'
    })

    expect(fetchMock).toHaveBeenCalledWith('https://play.nuxt.com/api/share', expect.objectContaining({
      method: 'POST',
      body: JSON.stringify({
        files: { 'nuxt.config.ts': 'export default defineNuxtConfig({})', 'app/app.vue': '<template><button /></template>' },
        nuxt: 5,
        preview: '/counter'
      })
    }))
    expect(ok).toEqual({
      url: 'https://play.nuxt.com/#files=123',
      title: 'Counter demo',
      repo: undefined,
      file: 'app/app.vue',
      nuxt: 5,
      preview: '/counter'
    })

    fetchMock.mockResolvedValueOnce(new Response(JSON.stringify({
      error: true,
      url: 'https://play.nuxt.com/api/share',
      message: '"repo" must be a web URL'
    }), { status: 400 }))
    const bad = await execute({ repo: 'nuxt/starter' })
    expect(bad).toEqual({ error: '"repo" must be a web URL' })

    fetchMock.mockResolvedValueOnce(new Response(JSON.stringify({ url: 'https://evil.example/redirect' }), { status: 200 }))
    const offOrigin = await execute({ files: { 'app/app.vue': '<template />' } })
    expect(offOrigin).toEqual({ error: 'play.nuxt.com could not create the link (200)' })
  })
})
