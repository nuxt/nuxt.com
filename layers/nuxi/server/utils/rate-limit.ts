import { and, eq, sql } from 'drizzle-orm'
import { createError, deriveSecret, getCookie, getRequestHeader, useSession, type RequestEvent } from 'nuxt/server'
import {
  DEFAULT_DAILY_LIMIT,
  ADMIN_DAILY_LIMIT,
  ANONYMOUS_IP_DAILY_LIMIT,
  FEEDBACK_DAILY_LIMIT,
  ANONYMOUS_FEEDBACK_DAILY_LIMIT,
  ANONYMOUS_FEEDBACK_IP_DAILY_LIMIT,
  anonymousIpKey,
  clientIp
} from '../../shared/utils/rate-limit'

type DbTransaction = Parameters<Parameters<typeof db.transaction>[0]>[0]

function today(): string {
  return new Date().toISOString().slice(0, 10)
}

const ANONYMOUS_COOKIE = 'nuxt-anonymous'

/** Signed-out visitors get a stable anonymous id in their own sealed cookie, for rate limiting only. */
async function useAnonymousSession(event: RequestEvent) {
  const password = await deriveSecret('nuxt.com:anonymous-session')
  return useSession<{ anonymousUserId?: string }>(event, { name: ANONYMOUS_COOKIE, password, maxAge: 60 * 60 * 24 * 365 })
}

/** Read the rate-limit principal from the browser's cookies — never mints. */
export async function getRateLimitPrincipalId(event: RequestEvent): Promise<string | undefined> {
  const session = await getUserSession(event)
  if (session.user) return session.user.id
  if (!getCookie(event, ANONYMOUS_COOKIE)) return undefined
  const anonymous = await useAnonymousSession(event)
  return anonymous.data.anonymousUserId
}

/** Mint a stable anonymous id in the browser's cookies — browser-facing routes only. */
export async function ensureRateLimitPrincipalId(event: RequestEvent): Promise<string> {
  const session = await getUserSession(event)
  if (session.user) return session.user.id

  const anonymous = await useAnonymousSession(event)
  if (anonymous.data.anonymousUserId) return anonymous.data.anonymousUserId

  const anonymousUserId = crypto.randomUUID()
  await anonymous.update({ anonymousUserId })
  return anonymousUserId
}

async function readUsage(userId: string, defaultLimit: number): Promise<{ used: number, remaining: number, limit: number }> {
  const [row] = await db.select().from(schema.agentDailyUsage)
    .where(and(eq(schema.agentDailyUsage.userId, userId), eq(schema.agentDailyUsage.dayKey, today())))
    .limit(1)
  const limit = row?.limitOverride ?? defaultLimit
  const used = row?.count ?? 0
  return { used, remaining: Math.max(0, limit - used), limit }
}

export async function checkAgentRateLimit(event: RequestEvent): Promise<{ used: number, remaining: number, limit: number }> {
  const userId = await ensureRateLimitPrincipalId(event)
  const session = await getUserSession(event)
  const usage = await readUsage(userId, session.user?.role === 'admin' ? ADMIN_DAILY_LIMIT : DEFAULT_DAILY_LIMIT)

  // Anonymous visitors also share a per-IP budget (see the agent's rate-limit hook).
  const ip = session.user ? undefined : clientIp(name => getRequestHeader(event, name))
  const ipKey = ip ? await anonymousIpKey(ip) : undefined
  if (!ipKey) return usage

  const ipUsage = await readUsage(ipKey, ANONYMOUS_IP_DAILY_LIMIT)
  const remaining = Math.min(usage.remaining, ipUsage.remaining)
  return { used: usage.limit - remaining, remaining, limit: usage.limit }
}

async function incrementDailyUsage(
  tx: DbTransaction,
  userId: string,
  dayKey: string,
  defaultLimit: number,
  limitMessage: (limit: number) => string
): Promise<{ used: number, remaining: number, limit: number }> {
  await tx.insert(schema.agentDailyUsage).values({ userId, dayKey, count: 1 })
    .onConflictDoUpdate({
      target: [schema.agentDailyUsage.userId, schema.agentDailyUsage.dayKey],
      set: { count: sql`${schema.agentDailyUsage.count} + 1` }
    })
  const [row] = await tx.select().from(schema.agentDailyUsage)
    .where(and(eq(schema.agentDailyUsage.userId, userId), eq(schema.agentDailyUsage.dayKey, dayKey)))
  const limit = row?.limitOverride ?? defaultLimit
  const used = row!.count
  if (used > limit) {
    throw createError({
      statusCode: 429,
      message: limitMessage(limit)
    })
  }
  return { used, remaining: limit - used, limit }
}

export async function consumeAgentRateLimitForUser(userId: string, defaultLimit = DEFAULT_DAILY_LIMIT): Promise<{ used: number, remaining: number, limit: number }> {
  const dayKey = today()

  return await db.transaction(tx =>
    incrementDailyUsage(tx, userId, dayKey, defaultLimit, limit => `You've reached the daily limit of ${limit} messages. Try again tomorrow.`)
  )
}

export async function consumeAgentRateLimit(event: RequestEvent): Promise<{ used: number, remaining: number, limit: number }> {
  const userId = await ensureRateLimitPrincipalId(event)
  const session = await getUserSession(event)
  return consumeAgentRateLimitForUser(userId, session.user?.role === 'admin' ? ADMIN_DAILY_LIMIT : DEFAULT_DAILY_LIMIT)
}

/**
 * Meters issue reports per session per day, and per IP per day for anonymous visitors.
 * Runs in one transaction so an IP rejection rolls back the session increment.
 */
export async function consumeFeedbackRateLimit(
  event: RequestEvent,
  { principalId, authenticated }: { principalId: string, authenticated: boolean }
): Promise<void> {
  const dayKey = today()
  const ip = authenticated ? undefined : clientIp(name => getRequestHeader(event, name))
  const ipKey = ip ? await anonymousIpKey(ip) : undefined
  if (!authenticated && !ipKey && process.env.VERCEL_ENV === 'production') {
    throw createError({
      statusCode: 503,
      message: 'Anonymous feedback is temporarily unavailable.'
    })
  }
  const limitMessage = () => 'Too many feedback reports today. Try again tomorrow.'

  const sessionLimit = authenticated ? FEEDBACK_DAILY_LIMIT : ANONYMOUS_FEEDBACK_DAILY_LIMIT

  await db.transaction(async (tx: DbTransaction) => {
    await incrementDailyUsage(tx, `feedback:${principalId}`, dayKey, sessionLimit, limitMessage)
    if (ipKey) {
      await incrementDailyUsage(tx, `feedback:${ipKey}`, dayKey, ANONYMOUS_FEEDBACK_IP_DAILY_LIMIT, limitMessage)
    }
  })
}
