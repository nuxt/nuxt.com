import { defineSlackRenderer, postCompletedSlackReply } from 'eve/channels/slack'
import { calls } from 'eve/events'
import { normalizePagePath } from '../docs-index.js'

export const REPLY_FEEDBACK_ACTION = 'nuxi_reply_feedback'

const SITE = 'https://nuxt.com'
const MAX_SOURCES = 4
const SECTIONS = /^\/(?:docs|modules|blog|deploy)\//u

export interface Source {
  label: string
  url: string
}

/** The page path of a nuxt.com link, root-relative or absolute, without its anchor or query. */
function pagePath(href: string): string | undefined {
  const path = href.trim().replace(/^https?:\/\/(?:www\.)?nuxt\.com(?=\/)/u, '').replace(/[#?].*$/u, '').replace(/\/$/u, '')
  return SECTIONS.test(path) ? path : undefined
}

/**
 * `/docs/4.x` and `/docs/4.x/getting-started` redirect to the introduction page (`routeRules` in
 * `nuxt.config.ts`), so they count as that page in Sources and link straight to it.
 */
function docsRedirect(path: string): string {
  const root = path.match(/^\/docs\/(\d+)\.x(?:\/getting-started)?$/u)
  if (!root) return path
  return `/docs/${root[1]}.x/getting-started/${root[1] === '2' ? 'installation' : 'introduction'}`
}

/** `use-state` as "Use state", for a page Nuxi read but didn't link. */
function labelFromPath(path: string) {
  const words = path.split('/').at(-1)!.replace(/-/gu, ' ')
  return words.charAt(0).toUpperCase() + words.slice(1)
}

function escapeMrkdwn(text: string) {
  return text.replace(/&/gu, '&amp;').replace(/</gu, '&lt;').replace(/>/gu, '&gt;')
}

/**
 * Nuxi links nuxt.com pages root-relative, as the web chat needs; Slack can't open `/docs/…`. This
 * makes those Markdown links absolute, leaving code blocks and inline code as written.
 */
export function absoluteLinks(reply: string): string {
  return reply
    .split(/(```[\s\S]*?```|`[^`\n]*`)/u)
    .map((part, index) => index % 2 ? part : part.replace(/\]\(\/(?!\/)/gu, `](${SITE}/`))
    .join('')
}

/**
 * The nuxt.com pages behind a reply: the ones it links, in Markdown or Slack form, then the ones
 * Nuxi read with `read_page`, one per page, as absolute links Slack can open.
 */
export function replySources(reply: string, readPaths: readonly string[]): Source[] {
  const pages = new Map<string, string>()
  const add = (href: string, label?: string) => {
    // `/docs/x` and `/docs/4.x/x` are one page, so key both by the path `read_page` would read.
    const linked = pagePath(href)
    const path = linked && docsRedirect(normalizePagePath(linked))
    if (path && !pages.has(path)) pages.set(path, label?.replace(/[`*_]/gu, '').trim() || labelFromPath(path))
  }
  for (const [, label, href] of reply.matchAll(/\[([^\]]+)\]\(([^)\s]+)\)/gu)) add(href!, label)
  for (const [, href, label] of reply.matchAll(/<(https?:\/\/[^|>]+)\|([^>]+)>/gu)) add(href!, label)
  // `read_page` takes `docs/4.x/x.md` or a full URL; use the path it actually read.
  for (const path of readPaths) add(docsRedirect(normalizePagePath(path)))
  return [...pages].slice(0, MAX_SOURCES).map(([path, label]) => ({ label, url: `${SITE}${path}` }))
}

/**
 * Posts each final reply, with absolute nuxt.com links, a "Sources" line when it rests on nuxt.com pages, and 👍 / 👎 buttons
 * whose clicks reach `onInteraction` in `channels/slack.ts`. `postCompletedSlackReply` keeps eve's
 * fallbacks: a reply too long or refused as blocks posts as plain Markdown or a snippet, without them.
 */
export const replyExtras = defineSlackRenderer({
  events: {
    async 'content.completed'(event, ctx, next) {
      const { phase, kind, value } = event.data
      if (phase !== 'reply' || kind !== 'text' || typeof value !== 'string' || !value.trim()) return next()

      const turnId = event.scope?.turnId
      const readPaths = turnId
        ? calls(ctx.view, { turnId, name: 'read_page' })
            // `read_page` returns `{ error }` for a page that doesn't exist, which still completes the call.
            .filter(call => call.state === 'completed' && !(call.output && typeof call.output === 'object' && 'error' in call.output))
            .map(call => (call.input as { path?: unknown } | undefined)?.path)
            .filter((path): path is string => typeof path === 'string')
        : []
      const sources = replySources(value, readPaths)
      const markdown = absoluteLinks(value)

      await postCompletedSlackReply(ctx.channel, {
        markdown,
        blocks: [
          { type: 'markdown', text: markdown },
          ...(sources.length
            ? [{
                type: 'context',
                elements: [{
                  type: 'mrkdwn',
                  text: `Sources: ${sources.map(source => `<${source.url}|${escapeMrkdwn(source.label)}>`).join(' · ')}`
                }]
              }]
            : []),
          {
            type: 'context_actions',
            elements: [{
              type: 'feedback_buttons',
              action_id: REPLY_FEEDBACK_ACTION,
              positive_button: { text: { type: 'plain_text', text: 'Helpful' }, value: 'up', accessibility_label: 'Mark this answer as helpful' },
              negative_button: { text: { type: 'plain_text', text: 'Not helpful' }, value: 'down', accessibility_label: 'Mark this answer as not helpful' }
            }]
          }
        ]
      })
    }
  }
})
