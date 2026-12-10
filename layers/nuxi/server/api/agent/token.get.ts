import { defineHandler, handleCors } from 'nuxt/server'

/**
 * A short-lived Nuxi token for the visitor's nuxt.com account, or for their anonymous id when
 * signed out. Apps in `NUXI_HOST_ORIGINS` fetch it with `credentials: 'include'`: they share
 * nuxt.com's site, so the browser sends its cookies. The token carries the same principal as
 * the nuxt.com chat, so both spend the same daily quota.
 */
export default defineHandler(async (event) => {
  handleCors(event, { origin: NUXI_HOST_ORIGINS, credentials: true, methods: ['GET'] })
  event.res.headers.set('cache-control', 'no-store')

  const { user } = await getUserSession(event)
  const token = user
    ? await signNuxiToken(user.id, nuxiUserClaims(user))
    : await signNuxiToken(await ensureRateLimitPrincipalId(event), { principal_type: 'anonymous' })

  return { token, expiresIn: NUXI_TOKEN_TTL_SECONDS }
})
