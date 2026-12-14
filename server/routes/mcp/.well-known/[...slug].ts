import { defineHandler } from 'nuxt/server'

/**
 * Short-circuit unserved `/mcp/.well-known/*` probes with a plain 404 before
 * Nuxt's Vue SSR catch-all runs, since `experimental.early404` is off.
 */
export default defineHandler(() => new Response(null, { status: 404 }))
