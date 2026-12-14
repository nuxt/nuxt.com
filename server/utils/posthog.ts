import { PostHog } from 'posthog-node'
import type { McpPostHogClient } from '@nuxtjs/mcp-toolkit/posthog'

let client: PostHog | null | undefined

/** The server's PostHog client, or `null` when `NUXT_POSTHOG_KEY` is unset. */
export function usePostHog() {
  if (client === undefined) {
    const { key, host } = useRuntimeConfig().posthog
    client = key ? new PostHog(key, { host }) : null
    // Project filters drop `preview` and `development` events from insights.
    client?.register({ environment: process.env.VERCEL_ENV ?? 'development' })
  }
  return client
}

/** The client for the MCP `posthog()` observer, which the server definitions create before runtime config is read. */
export const mcpPostHogClient: McpPostHogClient = {
  capture: message => usePostHog()?.capture(message),
  captureException: (error, options) => usePostHog()?.captureException(error, options),
  flush: async () => usePostHog()?.flush()
}
