import type { NavigationItem } from 'comark-content'
import { navigationPath } from '#shared/utils/content'
import { pullNavigationPath } from '#shared/utils/pull'
import { l10nNavigationPath } from '#shared/utils/l10n'

/** Docs pages await the tree during SSR. Search reuses it or requests it on first open. */
export function useDocsNavigation({ deferred = false } = {}) {
  const { version } = useDocsVersion()
  const pull = usePullPreview()
  const locale = useDocsLocale()

  return useFetch<NavigationItem[]>(() => {
    if (pull.value) return pullNavigationPath(version.value, pull.value)
    return locale.value ? l10nNavigationPath(locale.value, version.value) : navigationPath(version.value)
  }, { key: () => `navigation:${version.value}`, server: !deferred, immediate: !deferred })
}
