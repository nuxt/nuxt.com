import { verify } from '@octokit/webhooks-methods'
import { waitUntil } from '@vercel/functions'
import { $fetch } from 'ofetch'
import type { ComarkContent, ContentListFile } from 'comark-content'
import { instanceBlobPath, navPathsForInstance, SEARCH_INDEXED_KEYS } from '#shared/utils/content'
import { DOC_VERSIONS, isDocVersion } from '#shared/utils/docs'
import { isLocalisedDocVersion, isLocalisedPage, L10N_INDEXABLE_PATH, L10N_LOCALE_CODES, l10nNavigationPath, l10nPagePath, localisePath } from '#shared/utils/l10n'
import type { GitHubPushPayload, GitHubReleaseWebhookPayload } from '../types/github'
import { findNewlyPublishedBlogPosts, isCommitSha, isZeroSha, type ContentChanges } from '../utils/content/webhook'
import { CHANGELOG_REPOS, type ChangelogRepo } from '../utils/changelog'
import { emitNuxtBlogPublished } from '../mcp/events/blog-published'
import { emitNuxtReleasePublished } from '../mcp/events/release-published'
import { createError, defineHandler, getRequestHeader, getRequestHost, getRequestProtocol, useRuntimeConfig } from 'nuxt/server'

/**
 * Content push webhook: purge exactly the URLs a commit changed.
 *
 * Registered on every repo (`nuxt/nuxt.com`, `nuxt/nuxt`, `nuxt/examples`, `nuxt/cli`).
 */

/** Each purge re-enters this deployment, so the ceiling is about not stampeding ourselves. */
const REVALIDATE_CONCURRENCY = 8

/** Why a route was purged — one value per `addPath` call site below. */
type PurgeReason = 'page' | 'payload' | 'raw' | 'nav' | 'linked' | 'artifact' | 'global'

/** Display/response order. */
const REASON_ORDER: PurgeReason[] = ['page', 'payload', 'raw', 'nav', 'linked', 'artifact', 'global']

/** `nav` is the only unbounded reason (a whole instance can be thousands of pages) — cap what the log prints. */
const MAX_LOGGED_PATHS_PER_REASON = 5

/** Instances whose sha-pinned artifacts are served (for search indexing) */
const isInstanceIndexedForSearch = (key: ContentInstanceKey): boolean => SEARCH_INDEXED_KEYS.has(key)

export default defineHandler(async (event) => {
  const secret = useRuntimeConfig().webhookSecret || process.env.WEBHOOK_SECRET
  const bypassToken = process.env.VERCEL_BYPASS_TOKEN

  if (!secret || !bypassToken) {
    throw createError({ status: 501, statusText: 'Revalidation webhook is not configured' })
  }

  const signature = getRequestHeader(event, 'x-hub-signature-256')
  if (!signature) {
    throw createError({ status: 401, statusText: 'Missing signature' })
  }

  const raw = await event.req.text()
  if (!raw) {
    throw createError({ status: 400, statusText: 'Empty body' })
  }
  if (!(await verify(secret, raw, signature))) {
    throw createError({ status: 401, statusText: 'Invalid signature' })
  }

  const requestId = getRequestHeader(event, 'x-vercel-id') ?? getRequestHeader(event, 'x-request-id') ?? 'local'
  const deliveryId = getRequestHeader(event, 'x-github-delivery')
  const tag = `[revalidate:${requestId}${deliveryId ? `:${deliveryId}` : ''}]`
  const timings = createTimings()

  const githubEvent = getRequestHeader(event, 'x-github-event')
  if (githubEvent === 'release') {
    const releasePayload = JSON.parse(raw) as GitHubReleaseWebhookPayload
    const releaseRepo = releasePayload.repository?.full_name
    const release = releasePayload.release

    if (releasePayload.action !== 'published' || !release?.tag_name || !release.html_url || release.draft || release.prerelease) {
      return { ok: true, skipped: 'ignored-release-action', action: releasePayload.action }
    }
    if (!releaseRepo || !(CHANGELOG_REPOS as readonly string[]).includes(releaseRepo)) {
      return { ok: true, skipped: 'untracked-release-repo', repo: releaseRepo }
    }

    const source = {
      repo: releaseRepo as ChangelogRepo,
      tag: release.tag_name,
      title: release.name,
      publishedAt: release.published_at ?? new Date().toISOString(),
      url: release.html_url,
      body: release.body ?? ''
    }

    if (import.meta.dev) {
      const emitted = await emitNuxtReleasePublished(source)
      return { ok: true, requestId, deliveryId, event: 'release', repo: releaseRepo, tag: release.tag_name, mcpEventId: emitted.eventId, dev: true }
    }

    const releaseBaseURL = `${getRequestProtocol(event, { xForwardedProto: true })}://${getRequestHost(event, { xForwardedHost: true })}`
    const releasePurgeHeaders: Record<string, string> = {
      ...(process.env.VERCEL_AUTOMATION_BYPASS_SECRET ? { 'x-vercel-protection-bypass': process.env.VERCEL_AUTOMATION_BYPASS_SECRET } : {}),
      'x-prerender-revalidate': bypassToken
    }

    waitUntil((async () => {
      await Promise.allSettled(['/changelog', '/raw/changelog.md'].map(path =>
        $fetch(path, { baseURL: releaseBaseURL, method: 'GET', headers: releasePurgeHeaders }).catch((error) => {
          console.error(`${tag} release purge failed for ${path}`, error?.statusCode ?? error?.message ?? error)
        })
      ))
      await emitNuxtReleasePublished(source).catch((error) => {
        console.error(`${tag} mcp release event delivery failed for ${releaseRepo}@${release.tag_name}`, error)
      })
    })())

    return { ok: true, requestId, deliveryId, event: 'release', repo: releaseRepo, tag: release.tag_name }
  }

  if (githubEvent !== 'push') {
    console.log(`${tag} skipped: ${githubEvent ?? 'unknown'} event`)
    return { ok: true, skipped: 'not-a-push-event', event: githubEvent }
  }

  const payload = JSON.parse(raw) as GitHubPushPayload
  const repo = payload.repository?.full_name
  const branch = payload.ref?.startsWith('refs/heads/') ? payload.ref.slice('refs/heads/'.length) : undefined

  if (!repo || !branch) {
    return { ok: true, skipped: 'not-a-branch-push', ref: payload.ref }
  }

  // One push can feed several instances (docs or cli versions).
  const impacted = impactedInstances(repo, branch)
  const translations = isTranslationsPush(repo, branch)
  if (!impacted.length && !translations) {
    return { ok: true, skipped: 'no-source-reads-this-ref', repo, branch }
  }
  const rebuilt = translations ? rebuiltLocales(payload.commits ?? []) : []
  if (translations && !rebuilt.length) {
    return { ok: true, skipped: 'no-bundle-changes', repo, branch }
  }

  const changesByInstance = new Map<ContentInstanceKey, ContentChanges>()
  for (const key of impacted) {
    const { name, source } = instanceSource(key)
    const changes = changesForSource(name, source.contentDir, payload.commits ?? [])

    if (changes.upserted.length || changes.removed.length || changes.navTouched) {
      changesByInstance.set(key, changes)
    }
  }

  if (!changesByInstance.size && !rebuilt.length) {
    return { ok: true, skipped: 'no-content-changes', repo, branch }
  }

  const pathsToPurge = new Set<string>()
  const pathsByScope = new Map<string, Map<PurgeReason, Set<string>>>()
  const summary: Record<string, { pages: string[], navChanged: boolean, sha?: string, indexableChanged?: string[] }> = {}
  const buildId = useRuntimeConfig().app.buildId

  /** Add a path to the purge set, and track it by scope and reason. */
  const addPath = (scope: string, reason: PurgeReason, path: string): void => {
    if (pathsToPurge.has(path)) return
    pathsToPurge.add(path)
    const byReason = pathsByScope.get(scope) ?? new Map<PurgeReason, Set<string>>()
    const paths = byReason.get(reason) ?? new Set<string>()
    paths.add(path)
    byReason.set(reason, paths)
    pathsByScope.set(scope, byReason)
  }

  const artifactPaths = new Set<string>()
  const rebuiltInstances = new Map<ContentInstanceKey, ComarkContent>()
  const publishedBlogPosts: Array<{ path: string, data: Record<string, unknown> }> = []

  for (const [instanceKey, changes] of changesByInstance) {
    const { headSha, outdatedItems, newItems, pagePaths, navChanged } = await timings.time(`rebuild:${instanceKey}`, async () => {
      // On a cold instance `getInstanceAtHead()` resolves the already-updated branch head (`after`),
      // so `outdatedItems` would equal `newItems` and miss brand-new public blog posts. Pinning to
      // GitHub's `payload.before` SHA establishes the true pre-push manifest when available.
      let outdatedItems: Record<string, ContentListFile>
      if (!import.meta.dev && isZeroSha(payload.before)) {
        outdatedItems = {}
      } else if (!import.meta.dev && isCommitSha(payload.before)) {
        const beforeInstance = contentInstanceAt(instanceKey, payload.before)
        try {
          await beforeInstance.init()
          outdatedItems = { ...(await beforeInstance.manifest()).items }
        } catch (error) {
          console.warn(`${tag} could not read pre-push manifest at ${payload.before} for ${instanceKey}, falling back to head`, error)
          const fallbackInstance = await getInstanceAtHead(instanceKey)
          await fallbackInstance.init()
          outdatedItems = { ...(await fallbackInstance.manifest()).items }
        } finally {
          await beforeInstance.dispose().catch(() => {})
        }
      } else {
        const outdatedInstance = await getInstanceAtHead(instanceKey)
        await outdatedInstance.init()
        outdatedItems = { ...(await outdatedInstance.manifest()).items }
      }

      const headSha = await resolveInstanceSha(instanceKey, { refresh: true })
      const newInstance = contentInstanceAt(instanceKey, headSha)
      await newInstance.init()
      const newItems = (await newInstance.manifest()).items

      rebuiltInstances.set(instanceKey, newInstance)

      return { headSha, outdatedItems, newItems, ...diffInstance(changes, outdatedItems, newItems) }
    })

    if (instanceKey === 'site') {
      publishedBlogPosts.push(...findNewlyPublishedBlogPosts(pagePaths, outdatedItems, newItems))
    }

    // Only purge the pages that are content routes
    // Also add their payload and raw URLs equivalent
    for (const path of pagePaths) {
      if (!isContentRoute(path)) continue
      addPath(instanceKey, 'page', path)
      addPath(instanceKey, 'payload', payloadUrlForPage(path, buildId))
      const rawPath = rawUrlForPage(event, path)
      if (rawPath) addPath(instanceKey, 'raw', rawPath)
      // Localised pages are rendered from the English one.
      for (const localised of localisedTwins(path)) addPath(instanceKey, 'page', localised)
      for (const localised of localisedPayloads(path)) addPath(instanceKey, 'payload', localised)
    }

    // Navigation renders on every page of the instance, so a change re-renders all of them.
    if (navChanged || changes.navTouched) {
      for (const navPath of navPathsForInstance(instanceKey)) {
        addPath(instanceKey, 'nav', navPath)
        for (const localised of localisedNavigationPaths(navPath)) addPath(instanceKey, 'nav', localised)
      }
      for (const item of Object.values(newItems)) {
        if (item.meta.kind !== 'document' || !isContentRoute(item.path)) continue
        addPath(instanceKey, 'nav', item.path)
        addPath(instanceKey, 'nav', payloadUrlForPage(item.path, buildId))
        const rawPath = rawUrlForPage(event, item.path)
        if (rawPath) addPath(instanceKey, 'nav', rawPath)
        for (const localised of localisedTwins(item.path)) addPath(instanceKey, 'nav', localised)
      }
    }

    // `/` and `/showcase` embed each other's content, so either changing purges both.
    if (pagePaths.includes('/') || pagePaths.includes('/showcase')) {
      for (const path of ['/', '/showcase']) {
        addPath(instanceKey, 'linked', path)
        addPath(instanceKey, 'linked', payloadUrlForPage(path, buildId))
      }
    }

    // `/updates` lists every blog post.
    if (pagePaths.some(path => path.startsWith('/blog/'))) {
      addPath(instanceKey, 'linked', '/updates')
      addPath(instanceKey, 'linked', payloadUrlForPage('/updates', buildId))
      const rawPath = rawUrlForPage(event, '/updates')
      if (rawPath) addPath(instanceKey, 'linked', rawPath)
    }

    // Purge the artifacts for the docs instance to ensure search is updated
    if (isInstanceIndexedForSearch(instanceKey)) {
      const artifactBase = instanceBlobPath(instanceKey, headSha)
      const manifestPath = `${artifactBase}/manifest.json`
      const snapshotPath = `${artifactBase}/snapshot/${instanceSource(instanceKey).name}.json`
      addPath(instanceKey, 'artifact', manifestPath)
      addPath(instanceKey, 'artifact', snapshotPath)
      artifactPaths.add(manifestPath).add(snapshotPath)
    }

    summary[instanceKey] = { pages: pagePaths, navChanged: navChanged || changes.navTouched }
  }

  // A rebuilt bundle re-renders the localised pages showing a changed record, and the English twins
  // whose `hreflang` lists their translation, or stops listing it.
  if (rebuilt.length) {
    const refreshed = await timings.time('l10n', () => refreshL10nBundles(rebuilt))
    for (const { locale, sha, pages, content, navigation, indexableChanged } of refreshed) {
      const scope = `l10n:${locale}`
      for (const path of pages) addPath(scope, navigation ? 'nav' : 'page', localisePath(locale, path))
      for (const path of content) addPath(scope, 'payload', l10nPagePath(locale, path))
      for (const version of DOC_VERSIONS.filter(isLocalisedDocVersion)) addPath(scope, 'nav', l10nNavigationPath(locale, version))
      for (const path of indexableChanged) {
        addPath(scope, 'linked', path)
        addPath(scope, 'linked', payloadUrlForPage(path, buildId))
      }
      summary[scope] = { pages, navChanged: navigation, sha, indexableChanged }
    }
  }

  // Invalidate global indexes: each is rebuilt from every instance, so any change invalidates them.
  const globalPaths = changesByInstance.size
    ? ['/llms.txt', '/llms-full.txt', '/sitemap.xml', '/sitemap.md', '/blog/rss.xml', '/design.md', L10N_INDEXABLE_PATH]
    : ['/sitemap.xml', L10N_INDEXABLE_PATH]
  const translatedInstances = new Set<ContentInstanceKey>(TRANSLATION_SOURCES.flatMap(source => source.instances))
  if (rebuilt.length || [...changesByInstance.keys()].some(key => translatedInstances.has(key))) {
    globalPaths.push('/translations', payloadUrlForPage('/translations', buildId))
  }
  for (const path of globalPaths) {
    addPath('global', 'global', path)
  }

  const blogEvents = publishedBlogPosts.map(post => ({
    path: post.path,
    title: String(post.data.title ?? post.path),
    description: String(post.data.description ?? ''),
    date: String(post.data.date ?? new Date().toISOString()),
    category: typeof post.data.category === 'string' ? post.data.category : 'Article',
    tags: Array.isArray(post.data.tags) ? post.data.tags.map(String) : []
  }))

  console.log(`${tag} ${repo}@${branch} → ${JSON.stringify(summary)} | ${pathsToPurge.size} route(s) | ${timings.format()}`)
  logBreakdown(tag, pathsByScope)

  // Dev has no ISR cache to purge, and a nav-wide change here is ~1000 local SSR renders against
  // a dev server, not a purge.
  if (import.meta.dev) {
    for (const post of blogEvents) {
      await emitNuxtBlogPublished(post)
    }
    return {
      ok: true,
      requestId,
      delivery: deliveryId,
      repo,
      branch,
      instances: summary,
      routes: routesBreakdown(pathsByScope),
      dev: true
    }
  }

  const baseURL = `${getRequestProtocol(event, { xForwardedProto: true })}://${getRequestHost(event, { xForwardedHost: true })}`

  // Lets the deployment call itself while Vercel Authentication is on (preview deploys).
  const baseHeaders: Record<string, string> = process.env.VERCEL_AUTOMATION_BYPASS_SECRET
    ? { 'x-vercel-protection-bypass': process.env.VERCEL_AUTOMATION_BYPASS_SECRET }
    : {}

  // `x-prerender-revalidate` regenerates the ISR entry for the URL being fetched.
  const purgeHeaders = { ...baseHeaders, 'x-prerender-revalidate': bypassToken }

  // Vercel's `waitUntil`, not Nitro's `event.waitUntil`, which can orphan the work here.
  waitUntil((async () => {
    const absent: string[] = []

    // Parse every impacted instance up front, so the artifact fetches below hit a warm index.
    await timings.time('warm', async () => {
      for (const [instance, content] of rebuiltInstances) {
        await warmInstance(content).catch((error) => {
          console.error(`${tag} instance warm failed for ${instance}`, error?.message ?? error)
        })
      }
    })

    // Dispose the rebuilt instances
    await Promise.all([...rebuiltInstances.values()].map(content => content.dispose().catch(() => {})))

    // Warm the artifacts first, so the page purges below can benefit from it.Not a purge: the sha
    // is brand new, so there's nothing cached to invalidate.
    const artifactResults = await timings.time('artifact', () => settleInBatches([...artifactPaths], REVALIDATE_CONCURRENCY, (path) => {
      return $fetch(path, { baseURL, method: 'GET', headers: baseHeaders }).catch((error) => {
        console.error(`${tag}   ✗ ${path}`, error?.statusCode ?? error?.message ?? error)
        throw error
      })
    }))

    const pagePaths = [...pathsToPurge].filter(path => !artifactPaths.has(path))

    const pageResults = await timings.time('purge', () => settleInBatches(pagePaths, REVALIDATE_CONCURRENCY, path =>
      $fetch(path, { baseURL, method: 'GET', headers: purgeHeaders }).catch((error) => {
        // Content with no page of its own are filtered out
        if (error?.statusCode === 404) {
          absent.push(path)
          return
        }
        console.error(`${tag}   ✗ ${path}`, error?.statusCode ?? error?.message ?? error)
        throw error
      })
    ))

    const warmed = artifactResults.filter(result => result.status === 'fulfilled').length
    const purged = pageResults.filter(result => result.status === 'fulfilled').length - absent.length
    const failed = [...artifactResults, ...pageResults].filter(result => result.status === 'rejected').length
    console.log(`${tag} complete: ${warmed} warmed, ${purged} purged, ${absent.length} absent, ${failed} failed | ${timings.format()} | total=${timings.since()}ms`)
    logAbsent(tag, absent)

    for (const post of blogEvents) {
      await emitNuxtBlogPublished(post).catch((error) => {
        console.error(`${tag} mcp blog event delivery failed for ${post.path}`, error)
      })
    }
  })())

  return {
    ok: true,
    requestId,
    deliveryId,
    repo,
    branch,
    instances: summary,
    routes: routesBreakdown(pathsByScope)
  }
})

/** The localised URLs of an English page, when it has any. */
function localisedTwins(path: string): string[] {
  return isLocalisedPage(path) ? L10N_LOCALE_CODES.map(locale => localisePath(locale, path)) : []
}

/** What client-side navigation fetches for the localised URLs of an English page. */
function localisedPayloads(path: string): string[] {
  return isLocalisedPage(path) ? L10N_LOCALE_CODES.map(locale => l10nPagePath(locale, path)) : []
}

/** The localised trees of a navigation endpoint (`/api/navigation/4.x`). */
function localisedNavigationPaths(navPath: string): string[] {
  const version = navPath.split('/').pop()!
  if (!isDocVersion(version) || !isLocalisedDocVersion(version)) return []
  return L10N_LOCALE_CODES.map(locale => l10nNavigationPath(locale, version))
}

/** One log line per purged path, grouped by scope then reason */
function logBreakdown(tag: string, pathsByScope: Map<string, Map<PurgeReason, Set<string>>>): void {
  for (const [scope, byReason] of pathsByScope) {
    const total = [...byReason.values()].reduce((sum, paths) => sum + paths.size, 0)
    console.log(`${tag}   ${scope} (${total})`)

    for (const reason of REASON_ORDER) {
      const paths = byReason.get(reason)
      if (!paths?.size) continue

      const sorted = [...paths].sort()
      for (const path of sorted.slice(0, MAX_LOGGED_PATHS_PER_REASON)) {
        console.log(`${tag}     ${reason}\t${path}`)
      }
      if (sorted.length > MAX_LOGGED_PATHS_PER_REASON) {
        console.log(`${tag}     ${reason}\t...`)
      }
    }
  }
}

/** One log line per absent path — expected to be empty */
function logAbsent(tag: string, absent: string[]): void {
  for (const path of [...absent].sort()) {
    console.log(`${tag}   absent\t${path}`)
  }
}

/** Route counts by reason, aggregated across every scope */
function routesBreakdown(pathsByScope: Map<string, Map<PurgeReason, Set<string>>>): { total: number } & Partial<Record<PurgeReason, number>> {
  const byReason: Partial<Record<PurgeReason, number>> = {}

  for (const scoped of pathsByScope.values()) {
    for (const [reason, paths] of scoped) {
      byReason[reason] = (byReason[reason] ?? 0) + paths.size
    }
  }

  const total = Object.values(byReason).reduce((sum, count) => sum + (count ?? 0), 0)
  return { total, ...byReason }
}

/** `Promise.allSettled` over `items`, at most `size` in flight. */
async function settleInBatches<T>(
  items: T[],
  size: number,
  fn: (item: T) => Promise<unknown>
): Promise<PromiseSettledResult<unknown>[]> {
  const results: PromiseSettledResult<unknown>[] = []

  for (let index = 0; index < items.length; index += size) {
    // Not `.map(fn)` — `map` passes the index, which would land in a callee's optional parameter.
    results.push(...await Promise.allSettled(items.slice(index, index + size).map(item => fn(item))))
  }

  return results
}
