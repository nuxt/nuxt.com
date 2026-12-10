/**
 * Tokens that let apps other than nuxt.com talk to Nuxi. nuxt.com signs them with the
 * Better Auth `jwt` plugin (`/api/agent/token`), and Nuxi checks them against the
 * public keys at `/api/auth/jwks` (`agent/channels/eve.ts`).
 */
export const NUXI_TOKEN_ISSUER = 'https://nuxt.com'
export const NUXI_TOKEN_AUDIENCE = 'nuxi'
export const NUXI_TOKEN_TTL_SECONDS = 600

/** Apps allowed to fetch a token with the visitor's nuxt.com cookies and to call Nuxi from the browser. */
export const NUXI_HOST_ORIGINS = ['https://play.nuxt.com']

/** Claims besides `sub`, `iss`, `aud`, `iat` and `exp`. */
export interface NuxiTokenClaims {
  principal_type: 'user' | 'anonymous'
  login?: string
  name?: string
  avatar?: string
  role?: string
}
