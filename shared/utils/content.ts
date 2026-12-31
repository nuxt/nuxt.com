import { CLI_DOC_VERSIONS, hasCliDocs, type CliDocVersion } from './cli.ts'
import { DOC_VERSIONS, hasExamples, isArchivedDocVersion, isDocVersion, type DocVersion } from './docs.ts'
import { MODULE_DOCS_NAMES, hasModuleDocs, type ModuleDocsName } from './module-docs.ts'

/**
 * Identifies one of the content instances nuxt.com reads from.
 * One per repository, each pinned to a commit sha:
 * - `site` is nuxt.com's own content (blog, deploy, landing pages, agencies, templates…)
 * - `docs:<version>` a version of the Nuxt docs, from `nuxt/nuxt`
 * - `cli:<version>` the command reference backing that version, from `nuxt/cli` — mounted
 *   under the docs URL tree (`/docs/<version>/api/commands`) but its own repo, so its own instance
 * - `examples` the `nuxt/examples` showcase
 * - `module:<name>` a module's docs, from its own repo — mounted under its module page (`/modules/<name>`)
 */
export type ContentInstanceKey = 'site' | 'examples' | `docs:${DocVersion}` | `cli:${CliDocVersion}` | `module:${ModuleDocsName}`

/** The docs instance serving `version`, e.g. `docsInstanceKey('4.x') === 'docs:4.x'`. */
export function docsInstanceKey(version: DocVersion): ContentInstanceKey {
  return `docs:${version}`
}

/** The cli instance backing `version`'s command reference, e.g. `cliInstanceKey('4.x') === 'cli:4.x'`. */
export function cliInstanceKey(version: CliDocVersion): ContentInstanceKey {
  return `cli:${version}`
}

/** The instance serving a module's docs, e.g. `moduleInstanceKey('icon') === 'module:icon'`. */
export function moduleInstanceKey(name: ModuleDocsName): ContentInstanceKey {
  return `module:${name}`
}

/** Every instance nuxt.com serves, derived so a new docs version cannot be missed. */
export const CONTENT_INSTANCE_KEYS: ContentInstanceKey[] = [
  'site',
  'examples',
  ...DOC_VERSIONS.map(docsInstanceKey),
  ...CLI_DOC_VERSIONS.map(cliInstanceKey),
  ...MODULE_DOCS_NAMES.map(moduleInstanceKey)
]

/**
 * Instances indexed for search.
 */
export function searchInstanceKeys(version: DocVersion): ContentInstanceKey[] {
  return [
    docsInstanceKey(version),
    ...(hasCliDocs(version) ? [cliInstanceKey(version)] : []),
    ...(hasExamples(version) ? ['examples' as const] : []),
    ...(hasModuleDocsSearch(version) ? MODULE_DOCS_NAMES.map(moduleInstanceKey) : [])
  ]
}

/** Hosted module docs target current Nuxt: an archived version searches and lists only its own docs. */
export function hasModuleDocsSearch(version: DocVersion): boolean {
  return !isArchivedDocVersion(version)
}

/**
 * Whether `value` names an instance nuxt.com actually serves.
 *
 * The single answer to "is this a real instance", so the resolvers in
 * `server/utils/content/instances.ts` cannot drift from this type as versions come and go.
 */
export function isContentInstanceKey(value: string): value is ContentInstanceKey {
  if (value === 'site' || value === 'examples') return true
  if (value.startsWith('docs:')) return isDocVersion(value.slice('docs:'.length))
  if (value.startsWith('module:')) return hasModuleDocs(value.slice('module:'.length))

  return value.startsWith('cli:') && hasCliDocs(value.slice('cli:'.length))
}

/** All versions share one hub, so their names must be distinct identifiers. */
export function instanceName(key: ContentInstanceKey): string {
  return key.replace(/\W/g, '_')
}

/** Directory configuration (`.navigation.yml`), which contributes to the tree rather than a page. */
export function isNavigationConfig(file: string): boolean {
  return file.split('/').pop()!.startsWith('.navigation')
}

/**
 * Where a version's navigation tree is served — `navigationPath('4.x') === '/api/navigation/4.x'`.
 */
export function navigationPath(version: DocVersion): string {
  return `/api/navigation/${version}`
}
