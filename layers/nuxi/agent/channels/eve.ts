import { timingSafeEqual } from 'node:crypto'
import type { AuthFn } from 'eve/channels/auth'
import { localDev, vercelOidc } from 'eve/channels/auth'
import { defaultEveAuth, eveChannel, type EveAuthFn } from 'eve/channels/eve'
import { checkBotId } from 'botid/server'
import { appFetch, internalHeaders } from '../lib/internal-api.js'
import { isUnrecordedSession, requestedSessionId } from '../../shared/utils/eve-session.js'
import { anonymousIpKey, clientIp } from '../../shared/utils/rate-limit.js'

interface SessionPrincipal {
  principalId: string
  principalType: 'user' | 'anonymous'
  authenticated: boolean
  ownsSession?: boolean
  attributes?: {
    login?: string
    name?: string
    avatar?: string
    role?: string
  }
}

function nuxtSessionAuth(): AuthFn<Request> {
  return async (request) => {
    const cookie = request.headers.get('cookie') ?? ''
    if (!cookie) return null

    try {
      // Only POSTs carry the BotID challenge header; stream reconnects are GETs.
      if (request.method === 'POST') {
        const verification = await checkBotId()
        if (verification.isBot) return null
      }

      const sessionId = requestedSessionId(request.url)
      const mustOwnSession = sessionId !== undefined && isUnrecordedSession(sessionId)
      const query = mustOwnSession ? `?${new URLSearchParams({ sessionId })}` : ''
      const response = await appFetch(`/api/internal/session${query}`, {
        headers: await internalHeaders({ cookie })
      })

      if (!response.ok) return null

      const data = await response.json() as SessionPrincipal
      if (mustOwnSession && !data.ownsSession) return null

      const attributes: Record<string, string> = { ...data.attributes }
      if (data.principalType === 'anonymous') {
        // Anonymous ids are just a cookie, so `hooks/rate-limit.ts` also meters per IP.
        const ip = clientIp(name => request.headers.get(name))
        const ipKey = ip ? await anonymousIpKey(ip) : undefined
        if (ipKey) attributes.ip_key = ipKey
      }

      return {
        attributes,
        authenticator: data.authenticated ? 'github' : 'anonymous',
        issuer: 'nuxt.com',
        principalId: data.principalId,
        principalType: data.principalType === 'user' ? 'user' : 'anonymous'
      }
    } catch {
      return null
    }
  }
}

/**
 * The Nuxt server calling with the shared internal secret, such as ending a
 * deleted chat's session. It has no user cookie, and a server fetch can't pass BotID.
 */
function nuxtServerAuth(): AuthFn<Request> {
  return async (request) => {
    const secret = process.env.INTERNAL_API_SECRET?.trim()
    const expected = Buffer.from(`Bearer ${secret}`)
    const provided = Buffer.from(request.headers.get('authorization') ?? '')
    if (!secret || provided.length !== expected.length || !timingSafeEqual(provided, expected)) return null

    return {
      authenticator: 'internal',
      issuer: 'nuxt.com',
      principalId: 'nuxt.com',
      principalType: 'service'
    }
  }
}

const localDevAuth = localDev()

/**
 * `evals/` replace tools such as `search_docs` with fixed results, which needs `allowToolStubs`.
 * `localDev()` admits callers only on a local `eve dev` server, so deployments never grant it.
 */
const localDevWithStubs: EveAuthFn = async (request) => {
  const caller = await localDevAuth(request)
  if (!caller) return null
  // `evals/web` check the web chat's reply rules, which only a nuxt.com caller gets.
  if (request.headers.get('x-nuxi-eval-surface') === 'web') {
    return { authenticator: 'eval', issuer: 'nuxt.com', principalId: 'eval', principalType: 'anonymous', allowToolStubs: true }
  }
  return { ...caller, allowToolStubs: true }
}

export default eveChannel({
  auth: [
    nuxtSessionAuth(),
    nuxtServerAuth(),
    localDevWithStubs,
    vercelOidc()
  ],
  // Sessions belong to the visitor who started them; the Nuxt server ends them when a chat is deleted.
  sessionAccess: caller => caller.authenticator === 'internal',
  // Anything scoped to a single turn (the page the user has open) rides on
  // `clientContext` from the client instead — what lands here is prepended to
  // durable history, so it has to be worth keeping for the whole session.
  async onMessage(ctx, message) {
    const context: string[] = []
    const chatId = ctx.eve.request.headers.get('x-nuxi-chat-id')?.trim()
    const isNewSession = !ctx.eve.sessionId

    if (isNewSession && chatId) {
      try {
        const cookie = ctx.eve.request.headers.get('cookie') ?? ''
        const response = await appFetch(`/api/internal/chats/${encodeURIComponent(chatId)}/context`, {
          headers: await internalHeaders(cookie ? { cookie } : undefined)
        })

        if (response.ok) {
          const data = await response.json() as { summary?: string }
          if (data.summary) {
            context.push(`Prior conversation (for context):\n${data.summary}`)
          }
        } else {
          console.warn('[nuxi:eve] prior chat context unavailable', { chatId, status: response.status })
        }
      } catch (error) {
        // Non-fatal — continue without prior context
        console.warn('[nuxi:eve] prior chat context request errored', { chatId, error })
      }
    }

    if (typeof message === 'string' && message.trim()) {
      context.push(`User message: ${message}`)
    }

    return {
      auth: defaultEveAuth(ctx),
      context: context.length ? context : undefined
    }
  }
})
