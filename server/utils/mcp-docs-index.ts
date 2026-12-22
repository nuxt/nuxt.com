import type { Node } from 'comark'
import { render } from 'comark/render'
import { content } from '#server/content'
import { buildIndex, type DocPage, type DocsIndex } from '../../layers/nuxi/agent/lib/docs-index'
import { cliInstanceKey, docsInstanceKey, instanceName, moduleInstanceKey, type ContentInstanceKey } from '#shared/utils/content'
import type { CliDocVersion } from '#shared/utils/cli'
import { MODULE_DOCS_NAMES } from '#shared/utils/module-docs'

const INDEX_TTL_MS = 30 * 60 * 1000
const RENDER_CONCURRENCY = 24

const cache = new Map<CliDocVersion, Promise<DocsIndex>>()
const refreshing = new Set<CliDocVersion>()

async function mapConcurrent<T, R>(items: T[], limit: number, fn: (item: T) => Promise<R>): Promise<R[]> {
  const results: R[] = Array.from({ length: items.length })
  let next = 0
  await Promise.all(Array.from({ length: Math.min(limit, items.length) }, async () => {
    while (next < items.length) {
      const i = next++
      results[i] = await fn(items[i]!)
    }
  }))
  return results
}

async function loadInstanceDocs(
  key: ContentInstanceKey,
  opts?: { dir?: string }
): Promise<Array<{ page: DocPage, body: string | null }>> {
  const instance = content.from(instanceName(key))
  const items = await instance.list()
  const prefix = opts?.dir ? `${opts.dir}/` : undefined
  const pages = items
    .filter(item => item.meta.extension === '.md'
      && !item.meta.stem.split('/').pop()!.startsWith('.')
      && (!prefix || item.path.startsWith(prefix)))
    .sort((a, b) => a.path.localeCompare(b.path))

  return await mapConcurrent(pages, RENDER_CONCURRENCY, async (entry) => {
    const data = (entry.data ?? {}) as Record<string, unknown>
    const item = await instance.get(entry.path).catch(() => null)
    let body: string | null = null
    if (item && item.meta.kind === 'document' && Array.isArray(item.nodes)) {
      body = await render({ nodes: item.nodes as Node[] }).catch(() => null)
    }
    return {
      page: {
        title: (data.title as string) ?? entry.path,
        path: entry.path,
        description: (data.description as string) ?? ''
      },
      body
    }
  })
}

async function buildServerDocsIndex(version: CliDocVersion): Promise<{ index: DocsIndex, complete: boolean }> {
  const results = await Promise.allSettled([
    // Includes `/docs/${version}/errors/*` Nostics pages (omitted from /llms.txt navigation)
    loadInstanceDocs(docsInstanceKey(version)),
    loadInstanceDocs(cliInstanceKey(version)),
    loadInstanceDocs('examples'),
    loadInstanceDocs('site', { dir: '/deploy' }),
    loadInstanceDocs('site', { dir: '/blog' }),
    ...MODULE_DOCS_NAMES.map(name => loadInstanceDocs(moduleInstanceKey(name)))
  ])

  const entries = results.flatMap(r => r.status === 'fulfilled' ? r.value : [])
  if (!entries.length) {
    const firstError = results.find((r): r is PromiseRejectedResult => r.status === 'rejected')
    throw firstError?.reason ?? new Error(`Failed to load documentation index for ${version}`)
  }

  const complete = results.every(r => r.status === 'fulfilled')
  const index = buildIndex(
    entries.map(entry => entry.page),
    entries.map(entry => entry.body)
  )
  // Mark incomplete cold builds stale immediately so subsequent requests retry failed sources.
  if (!complete) index.loadedAt = 0
  return { index, complete }
}

/**
 * In-process BM25 docs index built directly from comark instances (bundled snapshots in prod),
 * avoiding the ~500 HTTP round-trips to `/raw/**.md` on cold serverless starts and covering
 * Nostics `/errors/*`, `/docs/examples/*`, and v3/v4/v5 docs.
 */
export function getServerDocsIndex(version: CliDocVersion = '4.x'): Promise<DocsIndex> {
  let pending = cache.get(version)
  if (!pending) {
    pending = buildServerDocsIndex(version)
      .then(({ index }) => index)
      .catch((error) => {
        if (cache.get(version) === pending) cache.delete(version)
        throw error
      })
    cache.set(version, pending)
  } else if (!refreshing.has(version)) {
    refreshing.add(version)
    pending
      .then(async (index) => {
        if (Date.now() - index.loadedAt <= INDEX_TTL_MS) return
        const { index: fresh, complete } = await buildServerDocsIndex(version)
        // Never overwrite a complete cached index with a partial refresh.
        if (complete || index.loadedAt === 0) {
          cache.set(version, Promise.resolve(fresh))
        }
      })
      .catch(() => {})
      .finally(() => refreshing.delete(version))
  }
  return pending
}
