import { createClient } from '@libsql/client'
import { z } from 'zod'
import { eq } from 'drizzle-orm'
import { drizzle } from 'drizzle-orm/libsql'
import { generateSQLiteDrizzleJson, generateSQLiteMigration } from 'drizzle-kit/api'
import { afterAll, beforeAll, describe, expect, it, vi } from 'vitest'
import * as appSchema from '../../server/db/schema'
import { requestEvent } from '../utils/request-event'

vi.mock('#server/db/schema', () => import('../../server/db/schema'))
vi.mock('botid/server', () => ({ checkBotId: async () => ({ isBot: false }) }))
vi.mock('eve/channels/auth', () => ({ localDev: () => () => null, vercelOidc: () => () => null }))
vi.mock('eve/channels/eve', () => ({ defaultEveAuth: vi.fn(), eveChannel: (config: unknown) => config }))
vi.mock('../../layers/nuxi/agent/lib/internal-api', () => ({
  internalHeaders: async (headers: Record<string, string>) => headers,
  appFetch: async (path: string, init: { headers: Record<string, string> }) => {
    const { default: handler } = await import('../../layers/nuxi/server/api/internal/session.get')
    return Response.json(await handler(requestEvent(path, init) as never))
  }
}))

const nuxiSchema = await import('../../layers/nuxi/server/db/schema')
const schema = { ...appSchema, ...nuxiSchema }
const db = drizzle(createClient({ url: ':memory:' }), { schema })

vi.stubGlobal('schema', schema)
vi.stubGlobal('db', db)
vi.stubGlobal('requireInternalRequest', () => {})
vi.stubGlobal('getRateLimitPrincipalId', async () => 'visitor')
vi.stubGlobal('uiMessagePartsSchema', z.array(z.unknown()))
vi.stubGlobal('getValidatedParams', async (event: { context: { params: unknown } }) => event.context.params)
vi.stubGlobal('requireUserSession', async (event: { req: Request }) => ({ user: { id: event.req.headers.get('cookie') } }))
vi.stubGlobal('getUserSession', async (event: { req: Request }) => {
  const id = event.req.headers.get('cookie')
  return { user: id === 'anonymous' ? undefined : { id, username: id, name: id, avatar: '', role: id === 'admin' ? 'admin' : 'user' } }
})
afterAll(() => vi.unstubAllGlobals())

const channel = (await import('../../layers/nuxi/agent/channels/eve')).default as unknown as {
  auth: [(request: Request) => Promise<{ principalId: string } | null>]
}

const sync = (await import('../../layers/nuxi/server/api/chats/[id]/sync.post')).default as unknown as (event: unknown) => Promise<unknown>

const EARLIER = 'wrun_41M97BV9F30GPAAVXB34ZX2VTY'
const RECENT = 'wrun_01MBZZZZZZ0GPAAVXB34ZX2VTY'

async function admits(path: string, cookie: string, method = 'GET') {
  const request = new Request(`https://nuxt.com/eve/v1/session${path}`, { method, headers: { cookie } })
  return await channel.auth[0](request) !== null
}

beforeAll(async () => {
  const statements = await generateSQLiteMigration(await generateSQLiteDrizzleJson({}), await generateSQLiteDrizzleJson(schema))
  for (const statement of statements) await db.run(statement)

  for (const id of ['owner', 'other', 'admin']) {
    await db.insert(schema.users).values({ id, name: id, avatar: '', username: id, provider: 'github', providerId: id })
  }
  await db.insert(schema.chats).values({ id: 'chat', userId: 'owner', visibility: 'public', state: { sessionId: EARLIER, streamIndex: 3 } })
  await db.insert(schema.chats).values({ id: 'unsynced', userId: 'other' })
})

describe('access to sessions without recorded members', () => {
  it('admits the owner of the saved chat', async () => {
    expect(await admits(`/${EARLIER}/stream?follow=0`, 'owner')).toBe(true)
    expect(await admits(`/${EARLIER}`, 'owner', 'POST')).toBe(true)
  })

  it.each(['anonymous', 'other', 'admin'])('refuses %s', async (cookie) => {
    expect(await admits(`/${EARLIER}/stream?follow=0`, cookie)).toBe(false)
    expect(await admits(`/${EARLIER}`, cookie, 'POST')).toBe(false)
    expect(await admits(`/${EARLIER}/descendants/stream`, cookie)).toBe(false)
  })

  it.each([
    ['an encoded id', `/${EARLIER.replace('w', '%77')}/stream`],
    ['a repeated slash', `//${EARLIER}/stream`],
    ['an unknown id format', '/session-1/stream'],
    ['a malformed encoding', '/%E0%A4%A/stream']
  ])('refuses %s', async (_, path) => {
    expect(await admits(path, 'anonymous')).toBe(false)
  })
})

describe('saving a session to a chat', () => {
  async function save(chatId: string, cookie: string, sessionId: string) {
    await sync(requestEvent(`/api/chats/${chatId}/sync`, {
      method: 'POST',
      headers: { cookie },
      params: { id: chatId },
      body: { messages: [{ id: 'reply', role: 'assistant', parts: [] }], session: { sessionId, streamIndex: 9 } }
    }))
    const [chat] = await db.select({ state: schema.chats.state }).from(schema.chats).where(eq(schema.chats.id, chatId))
    return chat?.state
  }

  it('does not take over an unrecorded session', async () => {
    expect(await save('unsynced', 'other', EARLIER)).toBeNull()
    expect(await admits(`/${EARLIER}/stream`, 'other')).toBe(false)
    expect(await db.$count(schema.messages, eq(schema.messages.chatId, 'unsynced'))).toBe(1)
  })

  it('moves the cursor of a session the chat already has, and takes recent ones', async () => {
    expect(await save('chat', 'owner', EARLIER)).toEqual({ sessionId: EARLIER, streamIndex: 9 })
    expect(await save('unsynced', 'other', RECENT)).toEqual({ sessionId: RECENT, streamIndex: 9 })
  })
})

it('leaves new and recent sessions to Eve', async () => {
  expect(await admits('', 'anonymous', 'POST')).toBe(true)
  expect(await admits(`/${RECENT}/stream`, 'anonymous')).toBe(true)
})
