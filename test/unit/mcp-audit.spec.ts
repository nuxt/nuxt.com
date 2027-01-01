import { createMcpHandler, createMcpOAuth, defineMcpEvent, defineMcpPrompt, defineMcpResource, defineMcpTool } from '@nuxtjs/mcp-toolkit/server'
import { auditMcpHandler, createMcpTestClient, textOf, toAiSdkTools } from '@nuxtjs/mcp-toolkit/testing'
import { generateText } from 'ai'
import { MockLanguageModelV3 } from 'ai/test'
import { createError } from 'h3'
import { createStorage } from 'unstorage'
import { afterAll, describe, expect, it, vi } from 'vitest'
import { FEEDBACK_RATINGS } from '../../shared/types/feedback'

// Tools cache via Nitro storage and read content via #agent-discovery, neither of which boots in unit tests.
const fetchMock = vi.hoisted(() => vi.fn())
vi.mock('nitro/cache', () => ({ defineCachedFunction: <T>(fn: T) => fn }))
vi.mock('ofetch', () => ({ $fetch: fetchMock }))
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
vi.mock('#agent-discovery', () => ({
  getAgentDocument: vi.fn(async () => ({ markdown: '# Stub', canonicalUrl: 'https://nuxt.com/docs/4.x' })),
  getAgentSiteUrl: vi.fn(() => 'https://nuxt.com'),
  rawUrl: vi.fn((_event: unknown, path: string) => `https://nuxt.com${path}`),
  useAgentDiscoveryConfig: vi.fn(() => ({ rawPrefix: '/raw' }))
}))

vi.stubGlobal('$fetch', fetchMock)
vi.stubGlobal('createError', createError)
vi.stubGlobal('defineMcpTool', defineMcpTool)
vi.stubGlobal('defineMcpPrompt', defineMcpPrompt)
vi.stubGlobal('defineMcpResource', defineMcpResource)
vi.stubGlobal('defineMcpEvent', defineMcpEvent)
vi.stubGlobal('FEEDBACK_RATINGS', FEEDBACK_RATINGS)
vi.stubGlobal('useEvent', () => ({}))
vi.stubGlobal('useStorage', () => createStorage())
vi.stubGlobal('listInstancePages', async () => [])
vi.stubGlobal('mcpPostHogClient', { capture: () => {} })
vi.stubGlobal('fetchModules', async () => [{ name: 'i18n', npm: '@nuxtjs/i18n', description: 'i18n features', category: 'Extensions', type: 'community' }])

afterAll(() => vi.unstubAllGlobals())

type DefinitionModule = { default: Record<string, unknown> & { name?: string } }
const stem = (path: string) => path.split('/').pop()!.replace(/\.ts$/, '')

async function loadDefinitions(glob: Record<string, () => Promise<DefinitionModule>>) {
  return Promise.all(
    Object.entries(glob).map(async ([path, load]) => {
      const { default: definition } = await load()
      return { ...definition, name: definition.name ?? stem(path) }
    })
  )
}

const publicToolGlobs = import.meta.glob<DefinitionModule>('../../server/mcp/tools/**/*.ts')
const publicPromptGlobs = import.meta.glob<DefinitionModule>('../../server/mcp/prompts/**/*.ts')
const publicEventGlobs = import.meta.glob<DefinitionModule>('../../server/mcp/events/**/*.ts')
const adminToolGlobs = import.meta.glob<DefinitionModule>('../../server/mcp-admin/tools/**/*.ts')
const adminPromptGlobs = import.meta.glob<DefinitionModule>('../../server/mcp-admin/prompts/**/*.ts')

const [publicServer, publicTools, publicPrompts, publicEvents, adminServer, adminTools, adminPrompts] = await Promise.all([
  import('../../server/mcp/index').then(m => m.default),
  loadDefinitions(publicToolGlobs),
  loadDefinitions(publicPromptGlobs),
  loadDefinitions(publicEventGlobs),
  import('../../server/mcp-admin/index').then(m => m.default),
  loadDefinitions(adminToolGlobs),
  loadDefinitions(adminPromptGlobs)
])

const publicHandler = createMcpHandler({
  ...publicServer,
  oauth: createMcpOAuth({
    resource: 'http://localhost/mcp',
    issuer: 'http://localhost',
    verify: () => false
  }),
  tools: publicTools as never,
  prompts: publicPrompts as never,
  events: publicEvents as never
})

const adminHandler = createMcpHandler({
  ...adminServer,
  oauth: createMcpOAuth({
    resource: 'http://localhost/mcp/admin',
    issuer: 'http://localhost',
    verify: (_token, event) => {
      event.context.oauth = { sub: 'admin', scope: 'admin:analytics admin:chats admin:templates admin:templates:write' }
      return true
    }
  }),
  authorize: () => true,
  tools: adminTools as never,
  prompts: adminPrompts as never
})

describe('MCP catalog audit', () => {
  it('passes strict contract and token-budget checks on the public /mcp server', async () => {
    const report = await auditMcpHandler(publicHandler, {
      strict: true,
      // `anonymous: true` adds OAuth `securitySchemes` metadata to each public tool entry.
      maxCatalogTokens: 4800
    })

    expect(report.issues).toEqual([])
    expect(report.ok).toBe(true)
    expect(report.catalog.toolCount).toBe(publicTools.length + 1)
    expect(report.catalog.promptCount).toBe(publicPrompts.length)
    expect(report.examples.found).toBeGreaterThan(0)
  })

  it('allows cross-origin browser requests on public /mcp while keeping origin protection on /mcp/admin', async () => {
    const body = JSON.stringify({ jsonrpc: '2.0', id: 1, method: 'tools/list' })
    const headers = {
      'content-type': 'application/json',
      'accept': 'application/json, text/event-stream',
      'origin': 'https://specforge.dev'
    }

    const publicRes = await publicHandler.fetch(new Request('http://localhost/mcp', { method: 'POST', headers, body }))
    expect(publicRes.status).toBe(200)

    const adminRes = await adminHandler.fetch(new Request('http://localhost/mcp/admin', {
      method: 'POST',
      headers: { ...headers, authorization: 'Bearer test' },
      body
    }))
    expect(adminRes.status).toBe(403)
  })

  it('passes strict contract and token-budget checks on the admin /mcp/admin server', async () => {
    const report = await auditMcpHandler(adminHandler, {
      headers: { authorization: 'Bearer test' },
      strict: true,
      maxCatalogTokens: 5200,
      maxDescriptionLength: 1600
    })

    expect(report.issues).toEqual([])
    expect(report.ok).toBe(true)
    expect(report.catalog.toolCount).toBe(adminTools.length)
    expect(report.catalog.promptCount).toBe(adminPrompts.length)
    expect(report.examples.found).toBeGreaterThan(0)
  })
})

describe('toAiSdkTools bridge', () => {
  it('exposes the public MCP handler as an AI SDK ToolSet and executes calls in memory', async () => {
    fetchMock.mockResolvedValueOnce({
      name: 'i18n',
      npm: '@nuxtjs/i18n',
      description: 'i18n features',
      category: 'Extensions',
      type: 'community'
    })

    const tools = await toAiSdkTools(publicHandler)
    expect(Object.keys(tools).sort()).toEqual([...publicTools.map(tool => tool.name), 'send-feedback'].sort())
    expect(tools['get-module']?.type).toBe('dynamic')

    const model = new MockLanguageModelV3({
      doGenerate: async () => ({
        content: [
          {
            type: 'tool-call',
            toolCallId: 'call-1',
            toolName: 'get-module',
            input: JSON.stringify({ slug: '@nuxtjs/i18n' })
          }
        ],
        finishReason: { unified: 'tool-calls', raw: 'tool_calls' },
        usage: {
          inputTokens: { total: 10, noCache: 10, cacheRead: undefined, cacheWrite: undefined },
          outputTokens: { total: 10, text: undefined, reasoning: undefined }
        },
        warnings: []
      })
    })

    const result = await generateText({
      model,
      prompt: 'Get details about @nuxtjs/i18n',
      tools
    })

    expect(result.toolCalls).toHaveLength(1)
    expect(result.toolCalls[0]).toMatchObject({ toolName: 'get-module', input: { slug: '@nuxtjs/i18n' } })
    expect(result.toolResults).toHaveLength(1)
    expect(JSON.parse(textOf(result.toolResults[0]!.output as Parameters<typeof textOf>[0]))).toMatchObject({
      name: 'i18n',
      npm: '@nuxtjs/i18n',
      url: 'https://nuxt.com/modules/i18n'
    })
  })

  it('allows anonymous send-feedback calls and delivers reports to observers', async () => {
    const reports: unknown[] = []
    const handler = createMcpHandler({
      ...publicServer,
      oauth: createMcpOAuth({
        resource: 'http://localhost/mcp',
        issuer: 'http://localhost',
        verify: () => false
      }),
      tools: publicTools as never,
      prompts: publicPrompts as never,
      observers: [{ name: 'test-feedback', feedback: report => void reports.push(report) }]
    })

    const client = await createMcpTestClient(handler)
    const result = await client.callTool({
      name: 'send-feedback',
      arguments: {
        kind: 'missing',
        summary: 'Anonymous feedback check'
      }
    })

    expect(result.isError).not.toBe(true)
    expect(reports).toHaveLength(1)
    expect(reports[0]).toMatchObject({ kind: 'missing', summary: 'Anonymous feedback check' })
  })
})
