import { invalidateByTag, waitUntil } from '@vercel/functions'
import { $fetch } from 'ofetch'
import { repoSlug, WebhookVerificationError, type ForgeEvent } from 'forges'
import { github } from 'forges/github'
import { content } from '../content'
import { cliInstanceKey, docsInstanceKey, instanceName } from '#shared/utils/content'
import { CURRENT_DOCS_VERSION, DOC_VERSIONS } from '#shared/utils/docs'
import { isLocalisedDocVersion, L10N_INDEXABLE_PATH, l10nNavigationPath, l10nPagePath, localisePath } from '#shared/utils/l10n'
import type { GitHubPushPayload, GitHubReleaseWebhookPayload } from '../types/github'
import { CHANGELOG_REPOS, type ChangelogRepo } from '../utils/changelog'
import { emitNuxtBlogPublished } from '../mcp/events/blog-published'
import { emitNuxtReleasePublished } from '../mcp/events/release-published'
import { createError, defineHandler, getRequestURL, useRuntimeConfig } from 'nuxt/server'

/** Each request renders a page on this deployment: limit how many run at once. */
const CONCURRENCY = 8

/** Requests to this deployment, past Vercel Authentication on previews. */
interface Origin {
  baseURL: string
  headers: Record<string, string>
}

/**
 * GitHub webhook for content pushes and releases:
 * - a release refreshes the changelog and notifies MCP subscribers
 * - a push to `nuxt/translations` refreshes its locale bundles
 * - a push to a content repository refreshes the instances reading it
 */
export default defineHandler(async (event) => {
  const secret = useRuntimeConfig().webhookSecret || process.env.WEBHOOK_SECRET
  if (!secret) {
    throw createError({ status: 501, statusText: 'Revalidation webhook is not configured' })
  }

  const events = await github({ webhookSecret: secret }).webhooks.ingest({ headers: event.req.headers, body: await event.req.text() }).catch((error) => {
    throw error instanceof WebhookVerificationError ? createError({ status: 401, statusText: 'Invalid signature' }) : error
  })
  const bypass = process.env.VERCEL_AUTOMATION_BYPASS_SECRET
  const origin: Origin = {
    baseURL: getRequestURL(event, { xForwardedHost: true, xForwardedProto: true }).origin,
    headers: bypass ? { 'x-vercel-protection-bypass': bypass } : {}
  }

  const release = events.find(({ detail }) => detail?.type === 'release')
  if (release) return publishRelease(release.payload as GitHubReleaseWebhookPayload, origin)

  const push = events.find(({ detail }) => detail?.type === 'push')
  if (!push) return { skipped: true }
  return refreshPush(push, origin)
})

/** A push to a branch: refresh the translations or the content instances reading it. */
async function refreshPush(push: ForgeEvent, origin: Origin) {
  if (!push.repo || push.detail?.type !== 'push' || !push.detail.ref.startsWith('refs/heads/')) return { skipped: true }
  const repo = repoSlug(push.repo)
  const branch = push.detail.ref.slice('refs/heads/'.length)

  // Only the original GitHub commits include file lists for translation bundles.
  if (isTranslationsPush(repo, branch)) return refreshTranslations(push.payload as GitHubPushPayload, origin)

  const keys = impactedInstances(repo, branch)
  if (!keys.length) return { skipped: true }
  return refreshContent(keys, origin)
}

/** Move each instance to its new head, purge what it served, and warm the affected pages. */
async function refreshContent(keys: ContentInstanceKey[], origin: Origin) {
  const settled = await Promise.allSettled(keys.map(async (key) => {
    // refresh() needs the stored pre-push head, even when its TTL has expired.
    const instance = content.from(instanceName(key))
    return { key, ...await instance.refresh() }
  }))
  // A refreshed instance has moved its head, so a retry won't see its changes: purge them before failing.
  const results = settled.flatMap(result => result.status === 'fulfilled' ? [result.value] : [])
  const failure = settled.find(result => result.status === 'rejected')
  const updated = results.filter(({ from, to }) => from !== to)
  const invalidated = [...new Set(updated.flatMap(result => result.tags))]

  // The Vercel preset tags responses with their content reads. Vercel accepts 16 tags per call.
  for (let i = 0; i < invalidated.length; i += 16) await invalidateByTag(invalidated.slice(i, i + 16))

  // Schedule the refreshed instance first: a retry won't see the same head change.
  const warmed = new Set(updated.flatMap(result => result.urls.warm.filter(isWarmedUrl)))
  const warm = (url: string) => fetch(new URL(url, origin.baseURL), { headers: origin.headers })
  const initial = requestAll([...warmed], warm)
  const site = updated.find(({ key }) => key === 'site')
  const posts = site?.changed.some(path => path.startsWith('/blog/'))
    ? await newlyPublishedBlogPosts(site.from, site.changed).catch((error) => {
        console.error('[revalidate] could not identify newly published blog posts', error)
        return []
      })
    : []
  if (warmed.size || posts.length) {
    waitUntil(initial.then(async () => {
      // After warming, so subscribers opening the post get the new page.
      for (const post of posts) {
        await emitNuxtBlogPublished(post).catch(error => console.error(`[revalidate] mcp blog event failed for ${post.path}`, error))
      }
    }))
  }

  const sidebar: ContentInstanceKey[] = [docsInstanceKey(CURRENT_DOCS_VERSION), cliInstanceKey(CURRENT_DOCS_VERSION), 'examples']
  if (updated.some(({ key, navigation }) => navigation && sidebar.includes(key))) {
    const siblings = sidebar.filter(key => !updated.some(result => result.key === key))
    const pages = await Promise.all(siblings.map(key => listInstancePages(key).catch((error) => {
      console.warn(`[revalidate] could not list ${key} for warming`, error)
      return []
    })))
    const offset = warmed.size
    for (const { path } of pages.flat()) warmed.add(encodeURI(path)).add(payloadUrlForPage(encodeURI(path)))
    // Keep both batches under the same concurrency limit.
    waitUntil(initial.then(() => requestAll([...warmed].slice(offset), warm)))
  }
  // A failed delivery can be redelivered from GitHub, which refreshes the failed instances again.
  if (failure) throw failure.reason

  const instances = Object.fromEntries(results.map(({ key, from, to, changed, removed }) => [key, { from, to, changed, removed }]))
  return { instances, invalidated, warmed: [...warmed], published: posts.map(post => post.path) }
}

/** A published Nuxt or official module release: refresh the changelog and notify MCP subscribers. */
async function publishRelease(payload: GitHubReleaseWebhookPayload, origin: Origin) {
  const repo = payload?.repository?.full_name
  const release = payload?.release
  if (payload?.action !== 'published' || !release?.tag_name || !release.html_url || release.draft || release.prerelease) {
    return { ok: true, skipped: 'ignored-release-action', action: payload?.action }
  }
  if (!repo || !(CHANGELOG_REPOS as readonly string[]).includes(repo)) {
    return { ok: true, skipped: 'untracked-release-repo', repo }
  }

  const source = {
    repo: repo as ChangelogRepo,
    tag: release.tag_name,
    title: release.name,
    publishedAt: release.published_at ?? new Date().toISOString(),
    url: release.html_url,
    body: release.body ?? ''
  }

  if (import.meta.dev) {
    const emitted = await emitNuxtReleasePublished(source)
    return { ok: true, event: 'release', repo, tag: release.tag_name, mcpEventId: emitted.eventId, dev: true }
  }

  waitUntil((async () => {
    // Releases aren't content: their ISR routes need explicit purges.
    await purgeRoutes(['/changelog', '/raw/changelog.md'], origin)
    await emitNuxtReleasePublished(source).catch(error => console.error(`[revalidate] mcp release event failed for ${repo}@${release.tag_name}`, error))
  })())

  return { ok: true, event: 'release', repo, tag: release.tag_name }
}

/**
 * Blog posts the push made public: new posts and draft-to-public transitions.
 * Edits to already public posts don't count, so each post notifies once.
 */
async function newlyPublishedBlogPosts(before: string | undefined, changed: string[]) {
  const site = content.from(instanceName('site'))
  const previous = before ? site.withRef(before) : undefined
  const posts = await Promise.all(changed.filter(path => path.startsWith('/blog/')).map(async (path) => {
    const [now, then] = await Promise.all([site.get(path), previous?.get(path)])
    if (!now || now.data.draft || (then && !then.data.draft)) return
    return {
      path,
      title: String(now.data.title ?? path),
      description: String(now.data.description ?? ''),
      date: String(now.data.date ?? new Date().toISOString()),
      category: typeof now.data.category === 'string' ? now.data.category : 'Article',
      tags: Array.isArray(now.data.tags) ? now.data.tags.map(String) : []
    }
  })).finally(() => previous?.dispose())
  return posts.filter(post => !!post)
}

/** Translation bundles live outside Nuxt Content, so their ISR routes still need explicit purges. */
async function refreshTranslations(payload: GitHubPushPayload, origin: Origin) {
  const locales = rebuiltLocales(payload.commits ?? [])
  if (!locales.length) return { ok: true, skipped: 'no-bundle-changes' }

  if (!process.env.VERCEL_BYPASS_TOKEN && !import.meta.dev) {
    throw createError({ status: 501, statusText: 'Translation revalidation is not configured' })
  }

  const refreshed = await refreshL10nBundles(locales)
  const paths = new Set(['/sitemap.xml', L10N_INDEXABLE_PATH, '/translations', payloadUrlForPage('/translations')])
  for (const { locale, pages, content, indexableChanged } of refreshed) {
    for (const path of pages) paths.add(localisePath(locale, path))
    for (const path of content) paths.add(l10nPagePath(locale, path))
    for (const version of DOC_VERSIONS.filter(isLocalisedDocVersion)) paths.add(l10nNavigationPath(locale, version))
    // English twins list their indexable translations in hreflang links.
    for (const path of indexableChanged) paths.add(path).add(payloadUrlForPage(path))
  }

  if (!import.meta.dev) waitUntil(purgeRoutes([...paths], origin))
  return { ok: true, refreshed, routes: { total: paths.size } }
}

/** Regenerate ISR routes that no content tag covers. No-op without `VERCEL_BYPASS_TOKEN`. */
async function purgeRoutes(paths: string[], { baseURL, headers }: Origin) {
  const token = process.env.VERCEL_BYPASS_TOKEN
  if (!token) return
  await requestAll(paths, path => $fetch(path, { baseURL, headers: { ...headers, 'x-prerender-revalidate': token } }).catch((error) => {
    if (error?.statusCode !== 404) console.error(`[revalidate] ${path}`, error?.statusCode ?? error?.message ?? error)
  }))
}

/** Run `request` for every item, {@link CONCURRENCY} at a time, ignoring failures. */
async function requestAll<T>(items: T[], request: (item: T) => Promise<unknown>) {
  for (let i = 0; i < items.length; i += CONCURRENCY) {
    await Promise.allSettled(items.slice(i, i + CONCURRENCY).map(request))
  }
}
