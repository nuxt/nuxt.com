import { invalidateByTag, waitUntil } from '@vercel/functions'
import { repoSlug, WebhookVerificationError } from 'forges'
import { github } from 'forges/github'
import { content } from '../content'
import { instanceName } from '#shared/utils/content'
import { DOC_VERSIONS } from '#shared/utils/docs'
import { isLocalisedDocVersion, L10N_INDEXABLE_PATH, l10nNavigationPath, l10nPagePath, localisePath } from '#shared/utils/l10n'
import type { GitHubPushPayload, GitHubReleaseWebhookPayload } from '../types/github'
import { CHANGELOG_REPOS, type ChangelogRepo } from '../utils/changelog'
import { emitNuxtBlogPublished } from '../mcp/events/blog-published'
import { emitNuxtReleasePublished } from '../mcp/events/release-published'
import { createError, defineHandler, getRequestHeader, getRequestURL, useRuntimeConfig } from 'nuxt/server'

export default defineHandler(async (event) => {
  const secret = useRuntimeConfig().webhookSecret || process.env.WEBHOOK_SECRET
  if (!secret) {
    throw createError({ status: 501, statusText: 'Revalidation webhook is not configured' })
  }

  const events = await github({ webhookSecret: secret }).webhooks.ingest({ headers: event.req.headers, body: await event.req.text() }).catch((error) => {
    throw error instanceof WebhookVerificationError ? createError({ status: 401, statusText: 'Invalid signature' }) : error
  })
  const { origin } = getRequestURL(event, { xForwardedHost: true, xForwardedProto: true })
  const bypass = process.env.VERCEL_AUTOMATION_BYPASS_SECRET
  const headers: Record<string, string> = bypass ? { 'x-vercel-protection-bypass': bypass } : {}

  if (getRequestHeader(event, 'x-github-event') === 'release') {
    return publishRelease(events[0]?.payload as GitHubReleaseWebhookPayload, origin, headers)
  }

  const push = events.find(({ detail }) => detail?.type === 'push')
  if (!push?.repo || push.detail?.type !== 'push' || !push.detail.ref.startsWith('refs/heads/')) return { skipped: true }

  const repo = repoSlug(push.repo)
  const branch = push.detail.ref.slice('refs/heads/'.length)

  if (isTranslationsPush(repo, branch)) {
    // Only the original GitHub commits include file lists for translation bundles.
    return refreshTranslations(push.payload as GitHubPushPayload, origin, headers)
  }

  const keys = impactedInstances(repo, branch)
  if (!keys.length) return { skipped: true }

  const results = await Promise.all(keys.map(async (key) => {
    // refresh() needs the stored pre-push head, even when its TTL has expired.
    const instance = content.from(instanceName(key))
    return { key, ...await instance.refresh() }
  }))
  const updated = results.filter(({ from, to }) => from !== to)
  const invalidated = [...new Set(updated.flatMap(result => result.tags.filter(isPurgedTag)))]
  const warmed = [...new Set(updated.flatMap(result => result.urls.warm.filter(isWarmedUrl)))]
  const site = updated.find(({ key }) => key === 'site')
  const posts = site?.changed.some(path => path.startsWith('/blog/')) ? await newlyPublishedBlogPosts(site.from, site.changed) : []

  // The Vercel preset tags responses with their content reads. Vercel accepts 16 tags per call.
  for (let i = 0; i < invalidated.length; i += 16) await invalidateByTag(invalidated.slice(i, i + 16))
  if (warmed.length || posts.length) {
    waitUntil((async () => {
      await Promise.allSettled(warmed.map(url => fetch(new URL(url, origin), { headers })))
      // After warming, so subscribers opening the post get the new page.
      for (const post of posts) {
        await emitNuxtBlogPublished(post).catch(error => console.error(`[revalidate] mcp blog event failed for ${post.path}`, error))
      }
    })())
  }

  const instances = Object.fromEntries(results.map(({ key, from, to, changed, removed }) => [key, { from, to, changed, removed }]))
  return { instances, invalidated, warmed, published: posts.map(post => post.path) }
})

/** A published Nuxt or official module release: refresh the changelog and notify MCP subscribers. */
async function publishRelease(payload: GitHubReleaseWebhookPayload, baseURL: string, headers: Record<string, string>) {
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

  const token = process.env.VERCEL_BYPASS_TOKEN
  waitUntil((async () => {
    // Releases aren't content: their ISR routes need explicit purges.
    if (token) {
      await Promise.allSettled(['/changelog', '/raw/changelog.md'].map(path =>
        $fetch(path, { baseURL, headers: { ...headers, 'x-prerender-revalidate': token } }).catch((error) => {
          console.error(`[revalidate] release purge failed for ${path}`, error?.statusCode ?? error?.message ?? error)
        })
      ))
    }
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
  }))
  await previous?.dispose()
  return posts.filter(post => !!post)
}

/** Translation bundles live outside Nuxt Content, so their ISR routes still need explicit purges. */
async function refreshTranslations(payload: GitHubPushPayload, baseURL: string, headers: Record<string, string>) {
  const locales = rebuiltLocales(payload.commits ?? [])
  if (!locales.length) return { ok: true, skipped: 'no-bundle-changes' }

  const token = process.env.VERCEL_BYPASS_TOKEN
  if (!token && !import.meta.dev) {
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

  if (token && !import.meta.dev) {
    const purgeHeaders = { ...headers, 'x-prerender-revalidate': token }
    const routes = [...paths]
    waitUntil((async () => {
      // A navigation change can affect every translated page. Limit concurrent SSR renders.
      for (let i = 0; i < routes.length; i += 8) {
        await Promise.all(routes.slice(i, i + 8).map(path => $fetch(path, { baseURL, headers: purgeHeaders }).catch((error) => {
          if (error?.statusCode !== 404) console.error(`[revalidate] ${path}`, error?.message ?? error)
        })))
      }
    })())
  }
  return { ok: true, refreshed, routes: { total: paths.size } }
}
