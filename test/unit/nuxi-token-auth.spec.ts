import { afterEach, beforeAll, beforeEach, describe, expect, it, vi } from 'vitest'
import { SignJWT, exportJWK, generateKeyPair, type CryptoKey, type JWTPayload } from 'jose'
import { nuxiTokenAuth } from '../../layers/nuxi/agent/lib/identity/token-auth'

const botId = vi.hoisted(() => ({ isBot: false }))
vi.mock('botid/server', () => ({ checkBotId: async () => ({ isBot: botId.isBot }) }))

const KID = 'nuxt-com-key'
let nuxtKey: CryptoKey
let otherKey: CryptoKey
let jwks: { keys: unknown[] }

beforeAll(async () => {
  const pair = await generateKeyPair('EdDSA', { crv: 'Ed25519' })
  nuxtKey = pair.privateKey
  otherKey = (await generateKeyPair('EdDSA', { crv: 'Ed25519' })).privateKey
  jwks = { keys: [{ ...await exportJWK(pair.publicKey), alg: 'EdDSA', kid: KID }] }
})

const fetchMock = vi.fn(async (url: string | URL) => String(url) === 'https://nuxt.com/api/auth/jwks'
  ? Response.json(jwks)
  : new Response('not found', { status: 404 }))

beforeEach(() => {
  vi.stubGlobal('fetch', fetchMock)
  vi.stubEnv('NUXT_PUBLIC_SITE_URL', 'https://nuxt.com')
  vi.stubEnv('INTERNAL_API_SECRET', 'test-secret')
  botId.isBot = false
})

afterEach(() => {
  vi.unstubAllEnvs()
  vi.unstubAllGlobals()
})

function sign(payload: JWTPayload, { key = nuxtKey, audience = 'nuxi', expiresIn = '10m' } = {}) {
  return new SignJWT(payload)
    .setProtectedHeader({ alg: 'EdDSA', kid: KID })
    .setIssuer('https://nuxt.com')
    .setAudience(audience)
    .setIssuedAt()
    .setExpirationTime(expiresIn)
    .sign(key)
}

function check(token: string) {
  return nuxiTokenAuth()(new Request('https://nuxt.com/eve/v1/session', {
    method: 'POST',
    headers: { 'authorization': `Bearer ${token}`, 'x-real-ip': '203.0.113.7' }
  }))
}

const admin = { sub: 'atinux-id', principal_type: 'user', login: 'atinux', role: 'admin' }

describe('nuxiTokenAuth', () => {
  it('admits a token nuxt.com signed, as the account it names', async () => {
    expect(await check(await sign(admin))).toEqual({
      attributes: { login: 'atinux', role: 'admin' },
      authenticator: 'github',
      issuer: 'nuxt.com',
      principalId: 'atinux-id',
      principalType: 'user'
    })
  })

  it('meters an anonymous token per IP as well', async () => {
    const auth = await check(await sign({ sub: 'visitor', principal_type: 'anonymous' }))
    expect(auth).toMatchObject({ principalId: 'visitor', principalType: 'anonymous', authenticator: 'anonymous' })
    expect(auth?.attributes?.ip_key).toMatch(/^anon-ip:[0-9a-f]{32}$/)
  })

  it('refuses a token signed with another key under nuxt.com\'s key id', async () => {
    expect(await check(await sign(admin, { key: otherKey }))).toBeNull()
  })

  it('refuses a signed token whose claims were changed', async () => {
    const [header, , signature] = (await sign({ sub: 'visitor', principal_type: 'anonymous' })).split('.')
    const forged = Buffer.from(JSON.stringify({ ...admin, iss: 'https://nuxt.com', aud: 'nuxi', exp: Math.floor(Date.now() / 1000) + 600 })).toString('base64url')
    expect(await check(`${header}.${forged}.${signature}`)).toBeNull()
  })

  it('refuses a valid token on a message that fails the bot check', async () => {
    botId.isBot = true
    expect(await check(await sign({ sub: 'visitor', principal_type: 'anonymous' }))).toBeNull()
  })

  it('refuses an expired token, and one meant for another audience', async () => {
    expect(await check(await sign(admin, { expiresIn: '-1m' }))).toBeNull()
    expect(await check(await sign(admin, { audience: 'mcp' }))).toBeNull()
  })
})
