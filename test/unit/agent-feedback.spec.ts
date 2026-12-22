import { mkdtempSync, readFileSync, rmSync } from 'node:fs'
import { tmpdir } from 'node:os'
import { join } from 'node:path'
import { createClient, type Client } from '@libsql/client'
import { drizzle, type LibSQLDatabase } from 'drizzle-orm/libsql'
import { eq } from 'drizzle-orm'
import { afterEach, beforeEach, describe, expect, it, vi } from 'vitest'
import { users } from '../../server/db/schema'
import { agentDailyUsage, chats, messages } from '../../layers/nuxi/server/db/schema'
import {
  ANONYMOUS_FEEDBACK_DAILY_LIMIT,
  ANONYMOUS_FEEDBACK_IP_DAILY_LIMIT,
  FEEDBACK_DAILY_LIMIT
} from '../../layers/nuxi/shared/utils/rate-limit'
import { requestEvent } from '../utils/request-event'

const checkBotIdMock = vi.fn()
vi.mock('botid/server', () => ({ checkBotId: checkBotIdMock }))

const migrationsDir = new URL('../../server/db/migrations/sqlite/', import.meta.url)
const journal = JSON.parse(readFileSync(new URL('meta/_journal.json', migrationsDir), 'utf8')) as { entries: { tag: string }[] }

async function applyMigrations(client: Client) {
  for (const { tag } of journal.entries) {
    await client.executeMultiple(readFileSync(new URL(`${tag}.sql`, migrationsDir), 'utf8').replaceAll('--> statement-breakpoint', ''))
  }
}

const getUserSessionMock = vi.fn()
const getRateLimitPrincipalIdMock = vi.fn()
const fetchMock = vi.hoisted(() => vi.fn())
vi.mock('ofetch', () => ({ $fetch: fetchMock }))

let dir: string
let client: Client
let testDb: LibSQLDatabase

vi.stubGlobal('schema', { users, chats, messages, agentDailyUsage })
vi.stubGlobal('getUserSession', getUserSessionMock)
vi.stubGlobal('getRateLimitPrincipalId', getRateLimitPrincipalIdMock)

vi.mock('nuxt/server', async importOriginal => ({
  ...await importOriginal<typeof import('nuxt/server')>(),
  useRuntimeConfig: () => ({
    linear: { apiKey: 'lin_api_test', teamId: 'team-1', projectId: 'proj-1' }
  })
}))

const { consumeFeedbackRateLimit } = await import('../../layers/nuxi/server/utils/rate-limit')
vi.stubGlobal('consumeFeedbackRateLimit', consumeFeedbackRateLimit)

const handler = (await import('../../layers/nuxi/server/api/agent/feedback.post')).default
const reportIssueTool = (await import('../../layers/nuxi/agent/tools/report_issue')).default

function feedbackEvent(body: Record<string, unknown>, headers: Record<string, string> = {}) {
  const event = requestEvent('/api/agent/feedback', { method: 'POST', body, headers })
  event.context.log = { set: vi.fn(), error: vi.fn(), emit: vi.fn() }
  return event
}

function lastLinearVariables() {
  const [, options] = fetchMock.mock.calls.at(-1)!
  return options.body.variables.input as { teamId: string, projectId: string, title: string, description: string }
}

beforeEach(async () => {
  dir = mkdtempSync(join(tmpdir(), 'nuxt-com-feedback-'))
  client = createClient({ url: `file:${join(dir, 'db.sqlite')}` })
  testDb = drizzle(client)
  await applyMigrations(client)
  vi.stubGlobal('db', testDb)
  vi.stubEnv('INTERNAL_API_SECRET', 'test-secret')

  checkBotIdMock.mockReset().mockResolvedValue({ isBot: false })
  getUserSessionMock.mockReset().mockResolvedValue({})
  getRateLimitPrincipalIdMock.mockReset().mockResolvedValue('anon-session-1')
  fetchMock.mockReset().mockResolvedValue({
    data: { issueCreate: { success: true, issue: { id: 'iss-1', url: 'https://linear.app/nuxt/issue/NUXT-1' } } }
  })
})

afterEach(() => {
  vi.unstubAllEnvs()
  client.close()
  rmSync(dir, { recursive: true, force: true })
})

async function seedUserChat(chatId: string, userId: string, userText = 'Secret DB question') {
  const now = new Date('2026-12-20T10:00:00Z')
  await testDb.insert(users).values({
    id: userId,
    name: userId,
    avatar: '',
    username: userId,
    provider: 'github',
    providerId: userId,
    createdAt: now
  })
  await testDb.insert(chats).values({ id: chatId, userId, createdAt: now })
  await testDb.insert(messages).values([
    { id: 'm1', chatId, role: 'user', parts: [{ type: 'text', text: userText }], createdAt: now },
    { id: 'm2', chatId, role: 'assistant', parts: [{ type: 'text', text: 'DB assistant reply' }], createdAt: now }
  ])
}

describe('POST /api/agent/feedback', () => {
  it('rejects bots flagged by BotID before checking session or calling Linear', async () => {
    checkBotIdMock.mockResolvedValueOnce({ isBot: true })

    await expect(handler(feedbackEvent({
      chatId: 'chat-1',
      title: 'Bot report',
      summary: 'Spam'
    }))).rejects.toMatchObject({ status: 403 })

    expect(getUserSessionMock).not.toHaveBeenCalled()
    expect(fetchMock).not.toHaveBeenCalled()
  })

  it('rejects requests without a signed-in user or anonymous chat session', async () => {
    getRateLimitPrincipalIdMock.mockResolvedValueOnce(undefined)

    await expect(handler(feedbackEvent({
      chatId: 'chat-1',
      title: 'No session',
      summary: 'Should fail'
    }))).rejects.toMatchObject({ status: 401 })

    expect(fetchMock).not.toHaveBeenCalled()
  })

  it('allows anonymous visitors with a chat session and attaches client transcript without reading DB chats', async () => {
    // Even if chatId matches a real private DB chat, anonymous callers must never read it.
    await seedUserChat('private-chat-id', 'owner-1', 'Private DB secret')

    const result = await handler(feedbackEvent({
      chatId: 'private-chat-id',
      title: 'SVG 404 in dev',
      summary: 'Public SVGs return 404 in Nuxt 5 alpha.',
      userFeedback: 'Tried removing early404.',
      messages: [
        { role: 'user', text: 'My SVGs in public/avatars 404' },
        { role: 'assistant', text: 'Let me help you file an issue.' }
      ]
    }, { 'x-real-ip': '203.0.113.10' }))

    expect(result).toEqual({ url: 'https://linear.app/nuxt/issue/NUXT-1' })
    const input = lastLinearVariables()
    expect(input.title).toBe('[Agent] SVG 404 in dev')
    expect(input.description).toContain('**Session:** Anonymous')
    expect(input.description).toContain('**User:** My SVGs in public/avatars 404')
    expect(input.description).toContain('**Agent:** Let me help you file an issue.')
    expect(input.description).not.toContain('Private DB secret')
  })

  it('uses the verified DB transcript for signed-in chat owners', async () => {
    await seedUserChat('chat-owner', 'user-1', 'Stored DB prompt')
    getUserSessionMock.mockResolvedValueOnce({ user: { id: 'user-1' } })

    const result = await handler(feedbackEvent({
      chatId: 'chat-owner',
      title: 'Nitro hook issue',
      summary: 'Had to filter vite:vue.',
      messages: [{ role: 'user', text: 'Forged client message' }]
    }))

    expect(result).toEqual({ url: 'https://linear.app/nuxt/issue/NUXT-1' })
    const input = lastLinearVariables()
    expect(input.description).toContain('**Session:** Signed-in user')
    expect(input.description).toContain('**User:** Stored DB prompt')
    expect(input.description).not.toContain('Forged client message')
  })

  it('forbids signed-in users from reporting against chats they do not own', async () => {
    await seedUserChat('chat-other', 'user-2')
    getUserSessionMock.mockResolvedValueOnce({ user: { id: 'user-1' } })

    await expect(handler(feedbackEvent({
      chatId: 'chat-other',
      title: 'Not my chat',
      summary: 'Should be forbidden'
    }))).rejects.toMatchObject({ status: 403 })

    expect(fetchMock).not.toHaveBeenCalled()
  })

  it('rate limits anonymous sessions at 3 reports per day before calling Linear', async () => {
    for (let i = 0; i < ANONYMOUS_FEEDBACK_DAILY_LIMIT; i++) {
      await handler(feedbackEvent({
        chatId: `chat-${i}`,
        title: `Report ${i}`,
        summary: 'Summary'
      }, { 'x-real-ip': '203.0.113.20' }))
    }

    await expect(handler(feedbackEvent({
      chatId: 'chat-over',
      title: 'One too many',
      summary: 'Summary'
    }, { 'x-real-ip': '203.0.113.20' }))).rejects.toMatchObject({ statusCode: 429 })

    expect(fetchMock).toHaveBeenCalledTimes(ANONYMOUS_FEEDBACK_DAILY_LIMIT)
  })

  it('gives signed-in users 10 reports per day without IP metering', async () => {
    await seedUserChat('chat-signed-in', 'user-limit')
    getUserSessionMock.mockResolvedValue({ user: { id: 'user-limit' } })

    for (let i = 0; i < FEEDBACK_DAILY_LIMIT; i++) {
      await handler(feedbackEvent({
        chatId: 'chat-signed-in',
        title: `Report ${i}`,
        summary: 'Summary'
      }, { 'x-real-ip': '203.0.113.25' }))
    }

    await expect(handler(feedbackEvent({
      chatId: 'chat-signed-in',
      title: 'One too many',
      summary: 'Summary'
    }, { 'x-real-ip': '203.0.113.25' }))).rejects.toMatchObject({ statusCode: 429 })

    expect(fetchMock).toHaveBeenCalledTimes(FEEDBACK_DAILY_LIMIT)
  })

  it('enforces the shared per-IP daily limit for anonymous visitors and rolls back the session count on IP rejection', async () => {
    const ip = '203.0.113.30'
    for (let i = 0; i < ANONYMOUS_FEEDBACK_IP_DAILY_LIMIT; i++) {
      const sessionIndex = Math.floor(i / ANONYMOUS_FEEDBACK_DAILY_LIMIT)
      getRateLimitPrincipalIdMock.mockResolvedValueOnce(`anon-ip-session-${sessionIndex}`)
      await handler(feedbackEvent({
        chatId: `chat-${i}`,
        title: `Report ${i}`,
        summary: 'Summary'
      }, { 'x-real-ip': ip }))
    }

    // A fresh session from the same IP hits the IP cap and rolls back its own session counter.
    getRateLimitPrincipalIdMock.mockResolvedValueOnce('anon-ip-session-fresh')
    await expect(handler(feedbackEvent({
      chatId: 'chat-ip-over',
      title: 'IP cap reached',
      summary: 'Summary'
    }, { 'x-real-ip': ip }))).rejects.toMatchObject({ statusCode: 429 })

    expect(fetchMock).toHaveBeenCalledTimes(ANONYMOUS_FEEDBACK_IP_DAILY_LIMIT)
    const rows = await testDb.select().from(agentDailyUsage)
      .where(eq(agentDailyUsage.userId, 'feedback:anon-ip-session-fresh'))
    expect(rows).toEqual([])
  })

  it('fails closed in production when an anonymous request has no IP key, while allowing signed-in users', async () => {
    vi.stubEnv('VERCEL_ENV', 'production')

    await expect(handler(feedbackEvent({
      chatId: 'chat-no-ip',
      title: 'Missing IP',
      summary: 'Summary'
    }))).rejects.toMatchObject({ statusCode: 503 })
    expect(fetchMock).not.toHaveBeenCalled()

    await seedUserChat('chat-prod-user', 'user-prod')
    getUserSessionMock.mockResolvedValueOnce({ user: { id: 'user-prod' } })
    const result = await handler(feedbackEvent({
      chatId: 'chat-prod-user',
      title: 'Signed in without IP',
      summary: 'Summary'
    }))
    expect(result).toEqual({ url: 'https://linear.app/nuxt/issue/NUXT-1' })
  })
})

describe('report_issue tool', () => {
  it('returns limits, error guidance, and GitHub fallbacks in its note', async () => {
    const result = await reportIssueTool.execute!(
      { title: 'SVG 404', summary: 'Public SVGs 404 in dev.' },
      {} as never
    ) as { title: string, summary: string, sent: boolean, note: string }

    expect(result.sent).toBe(false)
    expect(result.note).toContain(`${FEEDBACK_DAILY_LIMIT}/day`)
    expect(result.note).toContain(`${ANONYMOUS_FEEDBACK_DAILY_LIMIT}/day`)
    expect(result.note).toContain(`${ANONYMOUS_FEEDBACK_IP_DAILY_LIMIT}/day`)
    expect(result.note).toContain('https://github.com/nuxt/nuxt/issues')
    expect(result.note).toContain('https://github.com/nuxt/nuxt.com/issues')
  })
})
