import type { ContentFile } from 'comark-content'
import { createContentClient, type ContentClient, type ContentFetch } from 'comark-content/client'
import { instanceName, type ContentInstanceKey } from '#shared/utils/content'
import { instancePullPath, instanceRepo } from '#shared/utils/pull'
import { l10nContentBasePath } from '#shared/utils/l10n'

// The site's schema marks embedded Markdown fields, not the frontmatter of every page.
type PageClient = Pick<ContentClient, 'list' | 'navigation'> & {
  get: (path: string) => Promise<ContentFile | null>
}

const clients = new Map<ContentInstanceKey, ContentClient>()

const contentFetch: ContentFetch = <T>(url: string, options?: Record<string, any>) => $fetch<T>(url, options) as Promise<T>

/**
 * Client for one content instance — the app-side mirror of the server's `getInstanceAtHead()`:
 * - `site` (nuxt.com's own content: blog, deploy, landing pages…)
 * - `examples` (code examples)
 * - `docs:<version>` (one instance per docs version)
 * - `cli:<version>` (one instance per CLI version)
 *
 * Under a locale, the docs and their command reference are read localised.
 */
export function useContent(key: ContentInstanceKey): PageClient {
  const locale = useDocsLocale().value
  if (locale && (key.startsWith('docs:') || key.startsWith('cli:'))) {
    return createContentClient({ basePath: l10nContentBasePath(locale), fetch: contentFetch })
  }

  const pull = usePullPreview().value
  if (pull && instanceRepo(key) === pull.repo) {
    return createContentClient({ basePath: instancePullPath(key, pull), fetch: contentFetch })
  }

  let client = clients.get(key)
  if (!client) {
    client = createContentClient(instanceName(key), { basePath: '/__nuxt_content', fetch: contentFetch })
    clients.set(key, client)
  }
  return client
}
