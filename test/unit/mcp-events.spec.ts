import { createHmac, randomBytes, timingSafeEqual } from 'node:crypto'
import { createMcpHandler, createMcpOAuth, defineMcpEvent } from '@nuxtjs/mcp-toolkit/server'
import { listMcpEvents, pollMcpEvent } from '@nuxtjs/mcp-toolkit/testing'
import { createStorage } from 'unstorage'
import { afterAll, beforeEach, describe, expect, it, vi } from 'vitest'

vi.mock('nitropack/runtime', () => ({ defineCachedFunction: <T>(fn: T) => fn }))

import {
  createUpstashEventLogStorage,
  type BlogPublishedPayload,
  type ReleasePublishedPayload
} from '../../server/utils/mcp-events'

vi.stubGlobal('defineMcpEvent', defineMcpEvent)
vi.stubEnv('UPSTASH_REDIS_REST_URL', '')
vi.stubEnv('UPSTASH_REDIS_REST_TOKEN', '')
vi.stubEnv('KV_REST_API_URL', '')
vi.stubEnv('KV_REST_API_TOKEN', '')
afterAll(() => {
  vi.unstubAllGlobals()
  vi.unstubAllEnvs()
})

const { default: releasePublished, emitNuxtReleasePublished, releaseEventLog } = await import('../../server/mcp/events/release-published')
const { default: blogPublished, emitNuxtBlogPublished, blogEventLog } = await import('../../server/mcp/events/blog-published')

const MCP_MODERN_PROTOCOL_VERSION = '2026-07-28'

const testOAuth = createMcpOAuth({
  resource: 'http://localhost/mcp',
  issuer: 'https://nuxt.com',
  verify: (token, event) => {
    if (token !== 'agent-token') return false
    event.context.oauth = { sub: 'agent-user' }
    return true
  }
})

function verifyStandardWebhookSignature(input: {
  secret: string
  webhookId: string
  webhookTimestamp: string
  webhookSignature: string
  rawBody: string
}): boolean {
  if (!input.secret.startsWith('whsec_')) return false
  const key = Buffer.from(input.secret.slice(6), 'base64')
  const expected = createHmac('sha256', key)
    .update(`${input.webhookId}.${input.webhookTimestamp}.${input.rawBody}`)
    .digest('base64')
  return input.webhookSignature
    .split(/\s+/)
    .filter(token => token.startsWith('v1,'))
    .some((token) => {
      const provided = Buffer.from(token.slice(3))
      const target = Buffer.from(expected)
      return provided.length === target.length && timingSafeEqual(provided, target)
    })
}

async function subscribeRpc(
  handler: ReturnType<typeof createMcpHandler>,
  params: Record<string, unknown>,
  headers: Record<string, string> = {}
) {
  const response = await handler.fetch(new Request('http://localhost/mcp', {
    method: 'POST',
    headers: {
      'content-type': 'application/json',
      'accept': 'application/json, text/event-stream',
      'mcp-protocol-version': MCP_MODERN_PROTOCOL_VERSION,
      'mcp-method': 'events/subscribe',
      ...headers
    },
    body: JSON.stringify({
      jsonrpc: '2.0',
      id: 1,
      method: 'events/subscribe',
      params: {
        ...params,
        _meta: {
          'io.modelcontextprotocol/protocolVersion': MCP_MODERN_PROTOCOL_VERSION,
          'io.modelcontextprotocol/clientCapabilities': { extensions: { 'io.modelcontextprotocol/events': {} } },
          'io.modelcontextprotocol/clientInfo': { name: 'vitest-mcp-agent', version: '1.0.0' }
        }
      }
    })
  }))
  return await response.json() as { result?: { id: string }, error?: { code: number, message: string } }
}

describe('Nuxt MCP Events (poll and webhook)', () => {
  beforeEach(async () => {
    await releaseEventLog.clear()
    await blogEventLog.clear()
  })

  it('advertises poll and webhook delivery, validates filters, verifies HMAC challenge, and delivers filtered releases', async () => {
    const secret = `whsec_${randomBytes(32).toString('base64')}`
    const callbackUrl = 'https://agent-nuxt5.example/webhook'
    const received: Array<{ webhookId: string, data: ReleasePublishedPayload }> = []
    let challenges = 0

    const fakeFetch: typeof fetch = async (_input, init) => {
      const rawBody = String(init?.body ?? '')
      const headers = new Headers(init?.headers)
      expect(verifyStandardWebhookSignature({
        secret,
        webhookId: headers.get('webhook-id') ?? '',
        webhookTimestamp: headers.get('webhook-timestamp') ?? '',
        webhookSignature: headers.get('webhook-signature') ?? '',
        rawBody
      })).toBe(true)

      const envelope = JSON.parse(rawBody) as { type?: string, challenge?: string, data?: ReleasePublishedPayload }
      if (envelope.type === 'verification') {
        challenges++
        return new Response(JSON.stringify({ challenge: envelope.challenge }), { status: 200 })
      }
      if (envelope.data) {
        received.push({ webhookId: headers.get('webhook-id') ?? '', data: envelope.data })
      }
      return new Response(JSON.stringify({ ok: true }), { status: 200 })
    }

    const handler = createMcpHandler({
      name: 'Nuxt',
      oauth: testOAuth,
      anonymous: true,
      events: [releasePublished, blogPublished],
      eventsOptions: {
        chatgpt: true,
        webhook: {
          storage: createStorage(),
          fetch: fakeFetch
        }
      }
    })

    const listed = await listMcpEvents(handler)
    expect(listed.map(event => [event.name, event.delivery])).toEqual([
      ['nuxt.release.published', ['poll', 'webhook']],
      ['nuxt.blog.published', ['poll', 'webhook']]
    ])

    // Unauthenticated callers cannot subscribe via webhook (requires OAuth sub)
    const unauth = await subscribeRpc(handler, {
      name: 'nuxt.release.published',
      arguments: { repos: ['nuxt/nuxt'] },
      delivery: { mode: 'webhook', url: callbackUrl, secret }
    })
    expect(unauth.error?.message).toMatch(/authenticated caller/)

    // Strict filter schema rejects unknown keys
    const invalid = await subscribeRpc(handler, {
      name: 'nuxt.release.published',
      arguments: { repo: 'nuxt/nuxt' },
      delivery: { mode: 'webhook', url: callbackUrl, secret }
    }, { authorization: 'Bearer agent-token' })
    expect(invalid.error).toBeDefined()

    const sub = await subscribeRpc(handler, {
      name: 'nuxt.release.published',
      arguments: { repos: ['nuxt/nuxt'], kinds: ['major'], minMajor: 5 },
      delivery: { mode: 'webhook', url: callbackUrl, secret }
    }, { authorization: 'Bearer agent-token' })
    expect(sub.result?.id).toMatch(/^sub_/)
    expect(challenges).toBe(1)

    // Non-matching minor module release is skipped; matching Nuxt 5 major release is delivered
    await emitNuxtReleasePublished({
      repo: 'nuxt/ui',
      tag: 'v4.12.0',
      publishedAt: '2026-12-10T10:00:00.000Z',
      url: 'https://github.com/nuxt/ui/releases/tag/v4.12.0',
      body: 'Minor enhancements.'
    })
    await emitNuxtReleasePublished({
      repo: 'nuxt/nuxt',
      tag: 'v5.0.0',
      publishedAt: '2026-12-14T12:00:00.000Z',
      url: 'https://github.com/nuxt/nuxt/releases/tag/v5.0.0',
      body: '### Breaking Changes\n- Requires Nitro v3 and Vite 8.'
    })

    expect(received).toHaveLength(1)
    expect(received[0]!.webhookId).toBe('nuxt-release:nuxt/nuxt:v5.0.0')
    expect(received[0]!.data.version).toBe('5.0.0')
    expect(received[0]!.data.kind).toBe('major')
    expect(received[0]!.data.upgradeGuideUrl).toBe('https://nuxt.com/docs/5.x/getting-started/upgrade')
    expect(received[0]!.data.body).toContain('Nitro v3')
  })

  it('filters nuxt.blog.published by category and tags and retries failed webhook deliveries', async () => {
    const storage = createStorage()
    const secret = `whsec_${randomBytes(32).toString('base64')}`
    const callbackUrl = 'https://connectors.api.openai.com/webhook/mcp-events/test123'
    let attempts = 0
    const received: BlogPublishedPayload[] = []

    const fakeFetch: typeof fetch = async (_input, init) => {
      const envelope = JSON.parse(String(init?.body ?? '{}')) as { type?: string, challenge?: string, data?: BlogPublishedPayload }
      if (envelope.type === 'verification') {
        return new Response(JSON.stringify({ challenge: envelope.challenge }), { status: 200 })
      }
      attempts++
      if (attempts === 1) return new Response('unavailable', { status: 503 })
      if (envelope.data) received.push(envelope.data)
      return new Response(JSON.stringify({ ok: true }), { status: 200 })
    }

    const handler = createMcpHandler({
      name: 'Nuxt',
      oauth: testOAuth,
      anonymous: true,
      events: [blogPublished],
      eventsOptions: {
        chatgpt: true,
        webhook: {
          storage,
          fetch: fakeFetch
        }
      }
    })

    const sub = await subscribeRpc(handler, {
      name: 'nuxt.blog.published',
      arguments: { categories: ['Release'], tags: ['nuxt'] },
      delivery: { mode: 'webhook', url: callbackUrl, secret }
    }, { authorization: 'Bearer agent-token' })
    expect(sub.result?.id).toMatch(/^sub_/)

    await emitNuxtBlogPublished({
      path: '/blog/article-note',
      title: 'Community Update',
      description: 'Monthly roundup.',
      date: '2026-12-12T00:00:00.000Z',
      category: 'Article',
      tags: ['community']
    })
    await emitNuxtBlogPublished({
      path: '/blog/v5',
      title: 'Announcing Nuxt 5.0',
      description: 'Nitro v3 and Vite 8.',
      date: '2026-12-14T12:00:00.000Z',
      category: 'Release',
      tags: ['nuxt', 'release']
    })

    expect(attempts).toBe(1)
    expect(received).toHaveLength(0)

    vi.useFakeTimers()
    let retrySummary: Awaited<ReturnType<typeof handler.retryEvents>>
    try {
      vi.advanceTimersByTime(120_000)
      retrySummary = await handler.retryEvents()
    } finally {
      vi.useRealTimers()
    }

    expect(retrySummary).toEqual({ retried: 1, delivered: 1, failed: 0, expired: 0 })
    expect(attempts).toBe(2)
    expect(received).toHaveLength(1)
    expect(received[0]!.url).toBe('https://nuxt.com/blog/v5')
    expect(received[0]!.rawUrl).toBe('https://nuxt.com/raw/blog/v5.md')
  })

  it('serves anonymous events/poll with bootstrap cursors, filtering, and eventId deduplication', async () => {
    const handler = createMcpHandler({
      name: 'Nuxt',
      oauth: testOAuth,
      anonymous: true,
      events: [releasePublished, blogPublished],
      eventsOptions: {
        chatgpt: true,
        webhook: {
          storage: createStorage()
        }
      }
    })

    // Historical event emitted before client subscribes is not replayed on bootstrap poll
    await emitNuxtReleasePublished({
      repo: 'nuxt/nuxt',
      tag: 'v4.7.0',
      publishedAt: '2026-12-01T10:00:00.000Z',
      url: 'https://github.com/nuxt/nuxt/releases/tag/v4.7.0',
      body: 'Older minor release.'
    })

    const releaseBoot = await pollMcpEvent<ReleasePublishedPayload>(handler, {
      name: 'nuxt.release.published',
      arguments: { repos: ['nuxt/nuxt'], kinds: ['major'], minMajor: 5 }
    })
    expect(releaseBoot.events).toEqual([])
    expect(releaseBoot.cursor).toBe('1')
    expect(releaseBoot.nextPollMs).toBe(60_000)

    await emitNuxtReleasePublished({
      repo: 'nuxt/ui',
      tag: 'v5.0.0',
      publishedAt: '2026-12-14T10:00:00.000Z',
      url: 'https://github.com/nuxt/ui/releases/tag/v5.0.0',
      body: 'Different repo.'
    })
    await emitNuxtReleasePublished({
      repo: 'nuxt/nuxt',
      tag: 'v5.0.0',
      publishedAt: '2026-12-14T12:00:00.000Z',
      url: 'https://github.com/nuxt/nuxt/releases/tag/v5.0.0',
      body: '### Breaking Changes\n- Nitro v3.'
    })
    // Duplicate release emission with the same repo+tag does not add a second entry
    await emitNuxtReleasePublished({
      repo: 'nuxt/nuxt',
      tag: 'v5.0.0',
      publishedAt: '2026-12-14T12:00:00.000Z',
      url: 'https://github.com/nuxt/nuxt/releases/tag/v5.0.0',
      body: '### Breaking Changes\n- Nitro v3.'
    })

    const releasePoll = await pollMcpEvent<ReleasePublishedPayload>(handler, {
      name: 'nuxt.release.published',
      arguments: { repos: ['nuxt/nuxt'], kinds: ['major'], minMajor: 5 },
      cursor: releaseBoot.cursor
    })
    expect(releasePoll.events).toHaveLength(1)
    expect(releasePoll.events[0]!.eventId).toBe('nuxt-release:nuxt/nuxt:v5.0.0')
    expect(releasePoll.events[0]!.data.upgradeGuideUrl).toBe('https://nuxt.com/docs/5.x/getting-started/upgrade')
    expect(releasePoll.cursor).toBe('3')

    const releaseIdle = await pollMcpEvent<ReleasePublishedPayload>(handler, {
      name: 'nuxt.release.published',
      arguments: { repos: ['nuxt/nuxt'], kinds: ['major'], minMajor: 5 },
      cursor: releasePoll.cursor
    })
    expect(releaseIdle.events).toEqual([])
    expect(releaseIdle.cursor).toBe('3')

    // Blog poll filters by category and tags
    const blogBoot = await pollMcpEvent<BlogPublishedPayload>(handler, {
      name: 'nuxt.blog.published',
      arguments: { categories: ['Release'], tags: ['nuxt'] }
    })
    expect(blogBoot.events).toEqual([])
    expect(blogBoot.cursor).toBe('0')

    await emitNuxtBlogPublished({
      path: '/blog/other-note',
      title: 'Community Notes',
      description: 'Monthly digest.',
      date: '2026-12-13T00:00:00.000Z',
      category: 'Article',
      tags: ['community']
    })
    await emitNuxtBlogPublished({
      path: '/blog/v5',
      title: 'Announcing Nuxt 5.0',
      description: 'Nitro v3 and Vite 8.',
      date: '2026-12-14T12:00:00.000Z',
      category: 'Release',
      tags: ['nuxt', 'release']
    })

    const blogPoll = await pollMcpEvent<BlogPublishedPayload>(handler, {
      name: 'nuxt.blog.published',
      arguments: { categories: ['Release'], tags: ['nuxt'] },
      cursor: blogBoot.cursor
    })
    expect(blogPoll.events).toHaveLength(1)
    expect(blogPoll.events[0]!.data.url).toBe('https://nuxt.com/blog/v5')
    expect(blogPoll.events[0]!.data.rawUrl).toBe('https://nuxt.com/raw/blog/v5.md')
  })

  it('persists event log entries through Upstash REST commands under the mcp-events namespace', async () => {
    const kv = new Map<string, string>()
    const commands: string[][] = []
    const fakeFetch: typeof fetch = async (input, init) => {
      expect(String(input)).toBe('https://example.upstash.io')
      expect(new Headers(init?.headers).get('authorization')).toBe('Bearer test-token')
      const cmd = JSON.parse(String(init?.body ?? '[]')) as string[]
      commands.push(cmd)
      if (cmd[0] === 'GET') {
        return new Response(JSON.stringify({ result: kv.get(cmd[1]!) ?? null }), { status: 200 })
      }
      if (cmd[0] === 'SET') {
        kv.set(cmd[1]!, cmd[2]!)
        return new Response(JSON.stringify({ result: 'OK' }), { status: 200 })
      }
      if (cmd[0] === 'UNLINK') {
        kv.delete(cmd[1]!)
        return new Response(JSON.stringify({ result: 1 }), { status: 200 })
      }
      throw new Error(`Unexpected command: ${cmd[0]}`)
    }

    const storage = createUpstashEventLogStorage('https://example.upstash.io/', 'test-token', fakeFetch)
    await storage.setItem('log:nuxt.release.published:state', { headSeq: 1, trimmedBefore: 0, entries: [] })
    expect(kv.has('mcp-events:log:nuxt.release.published:state')).toBe(true)
    expect(await storage.getItem('log:nuxt.release.published:state')).toEqual({ headSeq: 1, trimmedBefore: 0, entries: [] })
    await storage.removeItem('log:nuxt.release.published:state')
    expect(await storage.getItem('log:nuxt.release.published:state')).toBeNull()
    expect(commands.map(c => c[0])).toEqual(['SET', 'GET', 'UNLINK', 'GET'])
  })

  it('still delivers webhook notifications if appending to the poll log fails', async () => {
    const secret = `whsec_${randomBytes(32).toString('base64')}`
    const callbackUrl = 'https://agent-nuxt5.example/webhook-resilience'
    const received: ReleasePublishedPayload[] = []

    const fakeFetch: typeof fetch = async (_input, init) => {
      const envelope = JSON.parse(String(init?.body ?? '{}')) as { type?: string, challenge?: string, data?: ReleasePublishedPayload }
      if (envelope.type === 'verification') {
        return new Response(JSON.stringify({ challenge: envelope.challenge }), { status: 200 })
      }
      if (envelope.data) received.push(envelope.data)
      return new Response(JSON.stringify({ ok: true }), { status: 200 })
    }

    const handler = createMcpHandler({
      name: 'Nuxt',
      oauth: testOAuth,
      anonymous: true,
      events: [releasePublished],
      eventsOptions: {
        chatgpt: true,
        webhook: {
          storage: createStorage(),
          fetch: fakeFetch
        }
      }
    })

    const sub = await subscribeRpc(handler, {
      name: 'nuxt.release.published',
      arguments: { repos: ['nuxt/nuxt'], kinds: ['major'], minMajor: 5 },
      delivery: { mode: 'webhook', url: callbackUrl, secret }
    }, { authorization: 'Bearer agent-token' })
    expect(sub.result?.id).toMatch(/^sub_/)

    const appendSpy = vi.spyOn(releaseEventLog, 'append').mockRejectedValueOnce(new Error('Upstash timeout'))
    const errorSpy = vi.spyOn(console, 'error').mockImplementation(() => {})
    try {
      await emitNuxtReleasePublished({
        repo: 'nuxt/nuxt',
        tag: 'v5.0.0',
        publishedAt: '2026-12-14T12:00:00.000Z',
        url: 'https://github.com/nuxt/nuxt/releases/tag/v5.0.0',
        body: 'Resilience check.'
      })
    } finally {
      appendSpy.mockRestore()
      errorSpy.mockRestore()
    }

    expect(received).toHaveLength(1)
    expect(received[0]!.tag).toBe('v5.0.0')
  })
})
