import { createAuthIdentifier } from 'evlog/better-auth'

// Only the user ID, never the name, email, IP or user agent. MCP endpoints record their own caller, so
// `userId` is the same person on /api requests, MCP calls and PostHog.
export default defineNitroPlugin((nitroApp) => {
  nitroApp.hooks.hook('request', createAuthIdentifier(useAuth, { fields: ['id'], session: false, include: ['/api/**'] }))
})
