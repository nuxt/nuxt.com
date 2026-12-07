import { defineComarkPlugin } from 'comark'
import { visit } from 'comark/utils'

/** First `[filename]` in a fence's meta: `twoslash [nuxt.config.ts]` -> `nuxt.config.ts`. */
const FILENAME_IN_META = /\[([^[\]]+)\]/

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

      const match = props.meta.match(FILENAME_IN_META)
      if (!match) return

      props.filename = match[1]!.trim()
      const meta = props.meta.replace(match[0], '').replace(/\s+/g, ' ').trim()
      if (meta) props.meta = meta
      else delete props.meta
    })
  }
}))
