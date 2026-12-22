import type { ContentFile, ContentListFile } from 'comark-content'
import { createContentClient, type ContentClient } from 'comark-content/client'
import { instanceName, type ContentInstanceKey } from '#shared/utils/content'
import { instancePullPath, instanceRepo } from '#shared/utils/pull'
import { l10nContentBasePath } from '#shared/utils/l10n'

/** A content client whose pages are untyped: `site` only declares `hero.tabs`. */
type PageClient = Omit<ContentClient, 'get' | 'list'> & {
  get: (path: string) => Promise<ContentFile | null>
  list: () => Promise<ContentListFile[]>
}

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
    return createContentClient({ basePath: l10nContentBasePath(locale), fetch: $fetch })
  }

  const pull = usePullPreview().value
  if (pull && instanceRepo(key) === pull.repo) {
    return createContentClient({ basePath: instancePullPath(key, pull), fetch: $fetch })
  }

  return content.from(instanceName(key))
}
