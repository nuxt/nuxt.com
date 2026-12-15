import { CURRENT_DOCS_VERSION, docsPathPrefix } from '#shared/utils/docs'
import { defineHandler, sendRedirect } from 'nuxt/server'

const MCP_DOCS_PATH = `${docsPathPrefix(CURRENT_DOCS_VERSION)}/guide/ai/mcp`

/**
 * Redirect browser visits to `/mcp` to the Nuxt MCP setup guide while leaving
 * MCP Streamable HTTP traffic (`POST`, `DELETE`, SSE `GET`) untouched.
 *
 * `@nuxtjs/mcp-toolkit` 1.0 removed its built-in `browserRedirect` option in
 * favor of Nuxt server middleware.
 */
export default defineHandler((event) => {
  if (event.url.pathname !== '/mcp' && event.url.pathname !== '/mcp/') return
  if (event.req.method !== 'GET' && event.req.method !== 'HEAD') return

  const accept = event.req.headers.get('accept')?.toLowerCase() ?? ''
  if (!accept.includes('text/html') || accept.includes('text/event-stream')) return

  event.res.headers.append('vary', 'Accept')
  return sendRedirect(event, MCP_DOCS_PATH, 302)
})
