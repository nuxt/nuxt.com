import { defineComarkPlugin } from 'comark'
import { visit } from 'comark/utils'

/**
 * First balanced `[...]` group in `meta`, nested brackets included,
 * so `twoslash [server/api/[id].ts]` yields `server/api/[id].ts`.
 */
function findFilename(meta: string): { start: number, end: number, filename: string } | undefined {
  const start = meta.indexOf('[')
  if (start === -1) return

  let depth = 0
  for (let i = start; i < meta.length; i++) {
    if (meta[i] === '[') depth++
    else if (meta[i] === ']' && --depth === 0) {
      // Same unescaping as comark's own `[filename]` parsing.
      const filename = meta.slice(start + 1, i).replace(/\\\\/g, '').trim()
      return filename ? { start, end: i + 1, filename } : undefined
    }
  }
}

/**
 * Reads `[filename]` from anywhere in a code fence's info string.
 * comark only takes it right after the language, so in ```` ```ts twoslash [nuxt.config.ts] ````
 * the filename stays in `meta` and the block renders without it.
 * Runs before the highlighter, which keeps the `pre` props it finds.
 */
export const codeblockFilename = defineComarkPlugin(() => ({
  name: 'codeblock-filename',
  post(state) {
    visit(state.tree, node => Array.isArray(node) && node[0] === 'pre', (node) => {
      const props = (node as [string, Record<string, unknown>])[1]
      if (!props || props.filename || typeof props.meta !== 'string') return

      const found = findFilename(props.meta)
      if (!found) return

      props.filename = found.filename
      const meta = `${props.meta.slice(0, found.start)} ${props.meta.slice(found.end)}`.replace(/\s+/g, ' ').trim()
      if (meta) props.meta = meta
      else delete props.meta
    })
  }
}))
