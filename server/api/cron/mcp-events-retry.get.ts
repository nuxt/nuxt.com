import { mcpEventsRetryHandler } from '@nuxtjs/mcp-toolkit/server'
import { mcp } from '@nuxtjs/mcp-toolkit/servers'

/**
 * Retries failed MCP event webhook deliveries from the durable retry queue.
 * Called by the Vercel cron in `nuxt.config.ts` with `Authorization: Bearer $CRON_SECRET`.
 */
export default mcpEventsRetryHandler(mcp)
