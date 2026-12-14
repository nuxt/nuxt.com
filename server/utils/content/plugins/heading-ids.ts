import { defineComarkPlugin } from 'comark'
import type { Node } from 'comark'
import type { TocLink } from 'comark/plugins/toc'
import { visit } from 'comark/utils'

const HEADING_TAG = /^h[1-6]$/

/** comark's heading slug, which `comark` does not export. */
function slugify(text: string): string {
  let slug = text
    .normalize('NFC')
    .toLowerCase()
    .trim()
    .replace(/\s+/g, '-')
    .replace(/[^\p{L}\p{M}\p{Nd}\p{Nl}_-]+/gu, '')
    .replace(/-{2,}/g, '-')
    .replace(/^[\p{M}-]+|-+$/gu, '')
  if (slug.charCodeAt(0) >= 48 && slug.charCodeAt(0) <= 57) slug = `_${slug}`
  return slug
}

function isBadge(node: Node): boolean {
  return Array.isArray(node) && node[0] === 'badge'
}

function hasBadge(node: Node): boolean {
  if (!Array.isArray(node)) return false
  for (let i = 2; i < node.length; i++) {
    if (isBadge(node[i] as Node) || hasBadge(node[i] as Node)) return true
  }
  return false
}

function textWithoutBadges(node: Node): string {
  if (typeof node === 'string') return node
  if (!Array.isArray(node) || isBadge(node)) return ''
  let text = ''
  for (let i = 2; i < node.length; i++) text += textWithoutBadges(node[i] as Node)
  return text
}

/** Text of a heading without its inline badges. */
export function headingText(node: Node): string {
  return textWithoutBadges(node).replace(/\s+/g, ' ').trim()
}

/** Ids written in the Markdown (`{#id}`, `{id="..."}`), per parse. */
const explicitIds = new WeakMap<object, Set<string>>()

function relink(links: TocLink[], headings: Map<string, { id: string, text: string }>) {
  for (const link of links) {
    const heading = headings.get(link.id)
    if (heading) Object.assign(link, heading)
    if (link.children) relink(link.children, headings)
  }
}

/**
 * Leaves inline badges out of heading ids and table of contents labels,
 * so `## Server Alias :badge[v4.3]` gets `#server-alias`.
 * Ids written in the source (`{#id}`, `::h2{id="..."}`, `<h2 id="...">`) are kept.
 * Runs after `toc()`, whose links it updates.
 *
 * Adds `meta.headingAliases`, mapping each id a badge used to produce to the id it has now.
 */
export const headingIds = defineComarkPlugin(() => ({
  name: 'heading-ids',
  markdownItPost(state) {
    const ids = new Set<string>()
    for (const token of state.tokens) {
      const id = HEADING_TAG.test(token.tag) && token.attrGet('id')
      if (id) ids.add(id)
    }
    explicitIds.set(state, ids)
  },
  post(state) {
    const headings: [string, Record<string, unknown>, ...Node[]][] = []
    visit(state.tree, node => Array.isArray(node) && HEADING_TAG.test(node[0] as string), (node) => {
      headings.push(node as typeof headings[number])
    })

    const badged = headings.filter(node => typeof node[1]?.id === 'string' && hasBadge(node) && slugify(headingText(node)))
    if (!badged.length) return

    const explicit = explicitIds.get(state)
    const renaming = new Set(badged.filter(node => !explicit?.has(node[1].id as string) && !(node[1].$ as { html?: unknown } | undefined)?.html))
    const taken = new Set(headings.filter(node => !renaming.has(node)).map(node => node[1]?.id))
    const relabelled = new Map<string, { id: string, text: string }>()
    const aliases: Record<string, string> = {}
    for (const node of badged) {
      const from = node[1].id as string
      const text = headingText(node)
      let id = from
      if (renaming.has(node)) {
        const slug = slugify(text)
        id = slug
        for (let n = 1; taken.has(id); n++) id = `${slug}-${n}`
        taken.add(id)
        node[1].id = id
        aliases[from] = id
      }
      relabelled.set(from, { id, text })
    }

    const meta = state.tree.meta as { toc?: { links?: TocLink[] }, headingAliases?: Record<string, string> }
    if (meta.toc?.links) relink(meta.toc.links, relabelled)
    if (Object.keys(aliases).length) meta.headingAliases = aliases
  }
}))
