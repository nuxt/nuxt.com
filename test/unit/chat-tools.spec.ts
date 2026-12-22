import type { DynamicToolUIPart, ToolUIPart } from 'ai'
import { describe, expect, it } from 'vitest'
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
