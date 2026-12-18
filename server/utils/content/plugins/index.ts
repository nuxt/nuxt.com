import linkify from 'comark/plugins/linkify'
import html from 'comark/plugins/html'
import alert from 'comark/plugins/alert'
import components from 'comark/plugins/components'
import attributes from 'comark/plugins/attributes'
import toc from 'comark/plugins/toc'
import emoji from 'comark/plugins/emoji'
import security from 'comark/plugins/security'
import markdownFields from 'comark-content/plugins/markdown-fields'
import media from 'comark-content/plugins/media'
import type { ContentPlugin } from 'comark-content'
// Explicit, not auto-imported: `modules/snapshot/` imports this file outside nitro.
import { highlightPlugin } from './highlight.ts'
import { codeblockFilename } from './codeblock-filename.ts'
import { headingIds } from './heading-ids.ts'
import { dottedFrontmatter } from './dotted-frontmatter.ts'
import { docsLinks } from './docs-links.ts'
import { repoImages } from './repo-images.ts'
import { docsMedia } from './docs-media.ts'
import { configDocs } from './config-docs.ts'
import { sanitizeData } from './sanitize-data.ts'
import { CLI_DOCS_REFS, CLI_DOCS_REPO, type CliDocVersion } from '../../../../shared/utils/cli.ts'
import { MODULE_DOCS, moduleDocsPathPrefix, type ModuleDocsName } from '../../../../shared/utils/module-docs.ts'
import type { DocVersion } from '../../../../shared/utils/docs.ts'
import type { ContentInstanceKey } from '../../../../shared/utils/content.ts'

/** One policy for Markdown (`security()`) and every file's data (`sanitizeData()`). */
export const SECURITY_OPTIONS = {
  blockedTags: ['script', 'iframe', 'embed', 'form', 'base', 'meta', 'link', 'style'],
  allowDataImages: false
}

/** Sanitizes Markdown bodies and their frontmatter, on a full parse. */
const securityPlugin = security(SECURITY_OPTIONS)

/**
 * Sanitizes every file's data (YAML not handled by `security()`)
 */
export const sanitizePlugin = sanitizeData(SECURITY_OPTIONS)

/**
 * The comark plugin chain every instance parses markdown with.
 * Bump `CONTENT_PARSER_VERSION` when it changes: cached bodies keep the old output.
 *
 * `markdown()` only installs `frontmatter()`, so the syntax plugins are listed here, `security` last.
 * `task-list` is left out: no page uses it.
 */
export const comarkPlugins = [
  linkify(),
  html(),
  alert(),
  components(),
  attributes(),
  codeblockFilename(),
  highlightPlugin,
  toc({ depth: 3 }),
  headingIds(),
  emoji(),
  securityPlugin
]

/** Per-instance plugins, on top of the shared `markdown()`/`yaml()`/`json()` chain. */
export function instancePlugins(key: ContentInstanceKey): ContentPlugin<Record<string, any>>[] {
  if (key === 'site') return [markdownFields()]
  if (key === 'examples') return [dottedFrontmatter()]
  if (key.startsWith('cli:')) {
    const version = key.slice('cli:'.length) as CliDocVersion
    // Command pages are written with the same unversioned `/docs/*` links as the docs.
    return [dottedFrontmatter(), docsLinks(version), repoImages(CLI_DOCS_REPO, CLI_DOCS_REFS[version].branch)]
  }
  if (key.startsWith('module:')) {
    const name = key.slice('module:'.length) as ModuleDocsName
    const { repo, branch } = MODULE_DOCS[name]
    // Images kept next to the pages (`./images/tab.png`) are media items, served from the instance.
    return [dottedFrontmatter(), repoImages(repo, branch), media(), docsMedia(moduleDocsPathPrefix(name))]
  }

  const version = key.slice('docs:'.length) as DocVersion

  return [
    dottedFrontmatter(),
    docsLinks(version),
    // 3.x is the only version with the marker, and the only one publishing `config.schema.json`.
    // Passed the chain rather than importing it: `configDocs` is imported here, so it cannot import back.
    ...(version === '3.x' ? [configDocs(comarkPlugins)] : [])
  ]
}
