import { test as base } from '@nuxt/test-utils/playwright'
import type { Request } from '@playwright/test'

export { expect } from '@nuxt/test-utils/playwright'

// Set by the e2e workflow to get through Vercel Deployment Protection. Only requests to the deployment under test get
// it, so third-party resources never see it. A redirect keeps the header, which the deployment's own redirects need
// (`/docs` redirects to `/docs/getting-started/introduction`).
const token = process.env.VERCEL_TRUSTED_OIDC_TOKEN
const origin = process.env.BASE_URL && new URL(process.env.BASE_URL).origin

export const test = base.extend({
  context: async ({ context }, use, testInfo) => {
    const pending = new Map<Request, number>()
    context.on('request', request => pending.set(request, Date.now()))
    context.on('requestfinished', request => pending.delete(request))
    context.on('requestfailed', request => pending.delete(request))

    if (token && origin) {
      await context.route(url => url.origin === origin, route => route.continue({
        headers: { ...route.request().headers(), 'x-vercel-trusted-oidc-idp-token': token }
      }))
    }
    await use(context)

    // The job log is public: print no headers, which hold the token, and no query strings.
    if (testInfo.status !== testInfo.expectedStatus) {
      const lines = [...pending].map(([request, start]) => {
        const url = new URL(request.url())
        const state = request.existingResponse() ? 'body unfinished' : 'no response'
        return `  ${Date.now() - start}ms ${request.resourceType()} ${url.origin}${url.pathname} (${state})`
      })
      console.log([`Pending requests when "${testInfo.title}" failed: ${lines.length}`, ...lines].join('\n'))
    }
  }
})
