import { defineHandler } from 'nuxt/server'

/**
 * Short-circuit unserved `.well-known/*` probes (such as MCP OAuth discovery)
 * with a plain 404 before Nuxt's Vue SSR catch-all runs, since
 * `experimental.early404` is off. Specific `.well-known` routes registered by
 * Nitro or modules take precedence over this catch-all.
 */
export default defineHandler(() => new Response(null, { status: 404 }))
