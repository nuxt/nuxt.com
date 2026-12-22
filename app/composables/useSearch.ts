import type { SearchOptions, SearchResult } from 'comark-content'
import { CONTENT_INSTANCE_KEYS, instanceName, searchInstanceKeys } from '#shared/utils/content'
import { instancePullPath, instanceRepo } from '#shared/utils/pull'

export function useSearch() {
  const { version } = useDocsVersion()
  const pull = usePullPreview().value
  const { open } = useContentSearch()
  const worker = useNuxtContentWorker({
    instances: () => searchInstanceKeys(version.value).map(instanceName),
    // Only the previewed repo needs the live endpoint. All other snapshots use Content's default path.
    basePath(name) {
      if (!pull) return
      const key = CONTENT_INSTANCE_KEYS.find(key => instanceName(key) === name)
      if (key && instanceRepo(key) === pull.repo) return instancePullPath(key, pull)
    }
  })

  function request() {
    if (worker.status.value === 'idle' || worker.status.value === 'error') {
      worker.warmup().catch(error => console.error('[search] could not load the search database', error))
    }
  }

  // After the first open, Content watches the active instances and warms new versions itself.
  watch(open, value => value && request(), { immediate: true })

  async function load() {
    request()
    // The agent must wait for the current version, even if it changed during warmup.
    await until(worker.status).toMatch(value => value === 'ready' || value === 'error', { timeout: 60_000 })
  }

  function search(query: string, opts?: SearchOptions): Promise<SearchResult[]> {
    return worker.search(query, { limit: 25, snippet: { columns: ['content'] }, ...opts })
  }

  return { search, status: worker.status, load, navigation: worker.navigation }
}
