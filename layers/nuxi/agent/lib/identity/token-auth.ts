import type { AuthFn } from 'eve/channels/auth'
import { checkBotId } from 'botid/server'
import { createRemoteJWKSet, customFetch, jwtVerify } from 'jose'
import { appOrigin, selfAccessHeaders } from '../internal-api.js'
import { anonymousIpKey, clientIp } from '../../../shared/utils/rate-limit.js'
import { NUXI_TOKEN_AUDIENCE, NUXI_TOKEN_ISSUER, type NuxiTokenClaims } from '../../../shared/utils/nuxi-token.js'

/** Anonymous ids are just a cookie, so `hooks/rate-limit.ts` also meters them per IP. */
export async function addIpKey(request: Request, attributes: Record<string, string>) {
  const ip = clientIp(name => request.headers.get(name))
  const ipKey = ip ? await anonymousIpKey(ip) : undefined
  if (ipKey) attributes.ip_key = ipKey
}

/**
 * Another app calling for a visitor, with a token from `/api/agent/token` or `/api/auth/token`.
 * The keys come from this deployment, with `selfAccessHeaders` so previews pass Vercel Authentication.
 * The principal matches the one `nuxtSessionAuth` gives the same visitor on nuxt.com, so quotas,
 * surface and admin role carry over.
 */
export function nuxiTokenAuth(): AuthFn<Request> {
  const keys = createRemoteJWKSet(new URL('/api/auth/jwks', appOrigin()), {
    [customFetch]: (url, init) => {
      const headers = new Headers(init.headers)
      for (const [name, value] of Object.entries(selfAccessHeaders())) headers.set(name, value)
      return fetch(url, { ...init, headers })
    }
  })

  return async (request) => {
    const token = request.headers.get('authorization')?.match(/^Bearer (ey\S+)$/)?.[1]
    if (!token) return null

    try {
      const { payload } = await jwtVerify<NuxiTokenClaims>(token, keys, { issuer: NUXI_TOKEN_ISSUER, audience: NUXI_TOKEN_AUDIENCE })
      if (!payload.sub) return null
      // Same bot check as the cookie path: anyone can fetch an anonymous token, so the
      // token alone doesn't prove a person sent the message. Stream reconnects are GETs.
      if (request.method === 'POST' && (await checkBotId()).isBot) return null

      const attributes: Record<string, string> = {}
      for (const key of ['login', 'name', 'avatar', 'role'] as const) {
        const value = payload[key]
        if (typeof value === 'string') attributes[key] = value
      }
      const isUser = payload.principal_type === 'user'
      if (!isUser) await addIpKey(request, attributes)

      return {
        attributes,
        authenticator: isUser ? 'github' : 'anonymous',
        issuer: 'nuxt.com',
        principalId: payload.sub,
        principalType: isUser ? 'user' : 'anonymous'
      }
    } catch {
      return null
    }
  }
}
