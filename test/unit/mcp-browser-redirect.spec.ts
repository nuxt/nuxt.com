import { describe, expect, it } from 'vitest'
import { CURRENT_DOCS_VERSION, docsPathPrefix } from '../../shared/utils/docs'
import { redirectOf, requestEvent } from '../utils/request-event'

const { default: handler } = await import('../../server/middleware/mcp-browser-redirect')

const EXPECTED_LOCATION = `${docsPathPrefix(CURRENT_DOCS_VERSION)}/guide/ai/mcp`
const BROWSER_ACCEPT = 'text/html,application/xhtml+xml,application/xml;q=0.9,image/avif,image/webp,*/*;q=0.8'

function run(path: string, { method = 'GET', accept }: { method?: string, accept?: string } = {}) {
  const headers: Record<string, string> = accept === undefined ? {} : { accept }
  const event = requestEvent(path, { method, headers })
  handler(event)
  return {
    redirect: redirectOf(event),
    vary: event.res.headers.get('vary')
  }
}

describe('mcp browser redirect middleware', () => {
  it.each(['/mcp', '/mcp/', '/mcp?utm_source=test'])('redirects browser GET %s to the MCP setup guide', (path) => {
    const result = run(path, { accept: BROWSER_ACCEPT })
    expect(result.redirect).toEqual({ location: EXPECTED_LOCATION, status: 302 })
    expect(result.vary).toBe('Accept')
  })

  it('redirects browser HEAD /mcp and matches Accept case-insensitively', () => {
    const result = run('/mcp', { method: 'HEAD', accept: 'TEXT/HTML' })
    expect(result.redirect).toEqual({ location: EXPECTED_LOCATION, status: 302 })
    expect(result.vary).toBe('Accept')
  })

  it.each([
    { label: 'SSE stream GET', method: 'GET', accept: 'text/event-stream' },
    { label: 'dual Accept GET with SSE', method: 'GET', accept: 'text/html, text/event-stream' },
    { label: 'JSON GET', method: 'GET', accept: 'application/json' },
    { label: 'wildcard GET (curl/fetch)', method: 'GET', accept: '*/*' },
    { label: 'missing Accept GET', method: 'GET', accept: undefined },
    { label: 'MCP JSON-RPC POST', method: 'POST', accept: 'application/json, text/event-stream' },
    { label: 'POST even with text/html Accept', method: 'POST', accept: BROWSER_ACCEPT },
    { label: 'session DELETE', method: 'DELETE', accept: BROWSER_ACCEPT },
    { label: 'CORS preflight OPTIONS', method: 'OPTIONS', accept: BROWSER_ACCEPT }
  ])('lets $label pass through to the MCP handler', ({ method, accept }) => {
    const result = run('/mcp', { method, accept })
    expect(result.redirect).toBeUndefined()
    expect(result.vary).toBeNull()
  })

  it.each([
    '/mcp/server-card',
    '/mcp/deeplink',
    '/mcp/badge.svg',
    '/mcp/admin',
    '/mcp/oauth/authorize',
    '/docs/4.x/guide/ai/mcp'
  ])('ignores sibling and unrelated route %s', (path) => {
    const result = run(path, { accept: BROWSER_ACCEPT })
    expect(result.redirect).toBeUndefined()
  })
})
