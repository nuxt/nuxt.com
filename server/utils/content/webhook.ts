import type { ContentListFile } from 'comark-content'
import type { GitHubPushCommit } from '../../types/github'
import { CONTENT_INSTANCE_KEYS, isNavigationConfig } from '#shared/utils/content'

/** How a push changed one source's files, already filtered to that source's `contentDir`. */
export interface ContentChanges {
  /** Manifest keys (`<source>/<stem><ext>`) of files added or modified. */
  upserted: string[]
  /** Manifest keys of files removed — only the previous manifest can resolve their paths. */
  removed: string[]
  /** A `.navigation.*` file changed, so the tree changed regardless of which pages did. */
  navTouched: boolean
}

/** Files a content source can actually serve. */
const CONTENT_EXTENSIONS = ['.md', '.yml', '.yaml', '.json']

/**
 * Every instance reading `repo` at `branch`.
 */
export function impactedInstances(repo: string, branch: string): ContentInstanceKey[] {
  return CONTENT_INSTANCE_KEYS.filter((key) => {
    const { source } = instanceSource(key)
    return source.repo === repo && source.branch === branch
  })
}

/**
 * A push's changed files for one source, named `sourceName` and reading `contentDir`
 * (see `instanceSource()`).
 */
export function changesForSource(sourceName: string, contentDir: string, commits: GitHubPushCommit[]): ContentChanges {
  const upserted = new Set<string>()
  const removed = new Set<string>()
  let navTouched = false

  const consider = (file: string, into: Set<string>) => {
    const key = manifestKeyFor(file, sourceName, contentDir)
    if (!key) return

    if (isNavigationConfig(file)) navTouched = true
    else into.add(key)
  }

  for (const commit of commits) {
    for (const file of commit.added ?? []) consider(file, upserted)
    for (const file of commit.modified ?? []) consider(file, upserted)
    for (const file of commit.removed ?? []) consider(file, removed)
  }

  // A path removed and re-added in the same push is an upsert, not a removal.
  for (const key of upserted) removed.delete(key)

  return { upserted: [...upserted], removed: [...removed], navTouched }
}

/**
 * Repo-relative path → the key it has in this source's manifest, or `null` when the source cannot
 * serve it (outside `contentDir`, or not a content extension).
 */
function manifestKeyFor(file: string, sourceName: string, contentDir: string): string | null {
  const dir = contentDir.replace(/^\/+|\/+$/g, '')
  const prefix = dir ? `${dir}/` : ''

  if (prefix && !file.startsWith(prefix)) return null
  if (!CONTENT_EXTENSIONS.some(extension => file.endsWith(extension))) return null

  return `${sourceName}/${file.slice(prefix.length)}`
}

/**
 * The payload URL a client-side navigation fetches for `path`.
 *
 * `experimental.payloadExtraction` is on, so every ISR page has a second cache entry holding its
 * data. Purging only the HTML leaves that stale, and a visitor navigating in-app would keep seeing
 * the old content — the shape is Nuxt's: `<path>/_payload.json?_b=<buildId>`.
 */
export function payloadUrlForPage(path: string, buildId: string): string {
  const base = path === '/' ? '/_payload.json' : `${path.replace(/\/$/, '')}/_payload.json`

  return buildId ? `${base}?_b=${buildId}` : base
}

/**
 * Which pages a push changed, and whether the tree itself moved.
 */
export function diffInstance(
  changes: ContentChanges,
  before: Record<string, ContentListFile> | null,
  after: Record<string, ContentListFile>
): { pagePaths: string[], navChanged: boolean } {
  const pagePaths = new Set<string>()

  // The manifest is keyed by page path; `meta.key` is the `<source>/<stem><ext>` a changed file maps
  // to. Indexing by it is what lets comark own the file → URL derivation.
  const afterByKey = indexByFileKey(after)
  const beforeByKey = before ? indexByFileKey(before) : null

  for (const key of changes.upserted) {
    const path = afterByKey.get(key)
    if (path) pagePaths.add(path)
  }
  for (const key of changes.removed) {
    const path = beforeByKey?.get(key)
    if (path) pagePaths.add(path)
  }

  // Without a previous manifest, assume the tree moved: purging every page of the instance is
  // wasteful but correct, and serving a stale navigation is not.
  if (!before) return { pagePaths: [...pagePaths], navChanged: true }

  const beforeKeys = Object.keys(before)
  const afterKeys = Object.keys(after)
  const navChanged = beforeKeys.length !== afterKeys.length
    || afterKeys.some(key => !before[key])
    // Listing fields (title, description, icon, `navigation`) are what the tree renders from.
    || afterKeys.some(key => before[key] && !sameListing(before[key]!, after[key]!))

  return { pagePaths: [...pagePaths], navChanged }
}

/** `<source>/<stem><ext>` → page path, the reverse of what the path-keyed manifest gives. */
function indexByFileKey(items: Record<string, ContentListFile>): Map<string, string> {
  const index = new Map<string, string>()
  for (const item of Object.values(items)) index.set(item.meta.key, item.path)

  return index
}

function sameListing(a: ContentListFile, b: ContentListFile): boolean {
  // Key order must not count: a cosmetic frontmatter reorder would otherwise read as a nav change
  // and purge every page of the instance.
  return a.path === b.path && hashManifestItem(a) === hashManifestItem(b)
}

const ZERO_SHA = '0000000000000000000000000000000000000000'
const COMMIT_SHA_RE = /^[0-9a-f]{40}$/i

/** True when `sha` is a valid non-zero 40-character Git commit SHA. */
export function isCommitSha(sha?: string): sha is string {
  return Boolean(sha && COMMIT_SHA_RE.test(sha) && sha !== ZERO_SHA)
}

/** True when `sha` is GitHub's all-zero ref creation/deletion sentinel. */
export function isZeroSha(sha?: string): boolean {
  return sha === ZERO_SHA
}

/**
 * Blog posts in `pagePaths` that are now public (non-draft) and were not public in `previousItems`.
 * Comparing against the pre-push manifest ensures brand-new posts and draft→public transitions emit
 * once, while edits to already-published posts do not re-fire.
 */
export function findNewlyPublishedBlogPosts(
  pagePaths: string[],
  previousItems: Record<string, ContentListFile>,
  newItems: Record<string, ContentListFile>
): Array<{ path: string, data: Record<string, unknown> }> {
  const published: Array<{ path: string, data: Record<string, unknown> }> = []
  for (const path of pagePaths) {
    if (!path.startsWith('/blog/')) continue
    const previous = previousItems[path]
    const wasPublic = Boolean(previous && !(previous.data as Record<string, unknown> | undefined)?.draft)
    if (wasPublic) continue
    const item = newItems[path]
    const data = (item?.data ?? {}) as Record<string, unknown>
    if (!item || data.draft) continue
    published.push({ path, data })
  }
  return published
}
