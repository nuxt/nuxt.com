import { defineHandler, getQuery } from 'nuxt/server'

/**
 * Starts GitHub sign-in, then comes back to `?redirect=` (a path on this site, such as the admin
 * MCP's authorization request). Better Auth handles the callback (`/api/auth/callback/github`) and
 * creates the session.
 */
export default defineHandler(async (event) => {
  const { redirect } = getQuery<{ redirect?: string | string[] }>(event)
  const auth = await useAuth()
  const { headers, response } = await auth.api.signInSocial({
    body: {
      provider: 'github',
      callbackURL: safeRedirectPath(Array.isArray(redirect) ? redirect[0] : redirect) ?? '/',
      errorCallbackURL: '/'
    },
    headers: event.req.headers,
    returnHeaders: true
  })
  return redirectWithCookies(event, headers, response.url!)
})
