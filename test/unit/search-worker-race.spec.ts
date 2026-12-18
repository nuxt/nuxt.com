import { until } from '@vueuse/core'
import { describe, expect, it, onTestFinished, vi } from 'vitest'
import { effectScope, nextTick, ref, toValue, watch, type MaybeRefOrGetter } from 'vue'
import { useSearch } from '../../app/composables/useSearch'
import type { PullTarget } from '../../shared/utils/pull'

function setup(pull: PullTarget | null = null) {
  const version = ref('4.x')
  const open = ref(false)
  const status = ref('idle')
  const worker = {
    status,
    warmup: vi.fn(async () => { status.value = 'loading' }),
    search: vi.fn(async () => [])
  }
  const createWorker = vi.fn((_options: { instances: MaybeRefOrGetter<string[]>, basePath: (name: string) => string | undefined }) => worker)
  vi.stubGlobal('useNuxtContentWorker', createWorker)
  vi.stubGlobal('useDocsVersion', () => ({ version }))
  vi.stubGlobal('usePullPreview', () => ref(pull))
  vi.stubGlobal('useContentSearch', () => ({ open }))
  vi.stubGlobal('watch', watch)
  vi.stubGlobal('until', until)

  const scope = effectScope()
  onTestFinished(() => {
    scope.stop()
    vi.unstubAllGlobals()
  })
  const palette = scope.run(useSearch)!
  const options = createWorker.mock.calls[0]![0]
  return { version, open, worker, palette, options }
}

describe('search worker integration', () => {
  it('loads on first open and follows version changes during warmup', async () => {
    const { version, open, options, worker, palette } = setup()
    expect(worker.warmup).not.toHaveBeenCalled()
    expect(toValue(options.instances)).toContain('docs_4_x')
    expect(options.basePath('docs_4_x')).toBeUndefined()

    open.value = true
    await nextTick()
    expect(worker.warmup).toHaveBeenCalledOnce()
    version.value = '2.x'
    expect(toValue(options.instances)).toContain('docs_2_x')
    expect(toValue(options.instances)).not.toContain('docs_4_x')
    expect(palette.status.value).toBe('loading')
    worker.status.value = 'ready'
    expect(palette.status.value).toBe('ready')
  })

  it('overrides only snapshots from the previewed repository', () => {
    const { options } = setup({ repo: 'nuxt', number: 33012 })
    expect(options.basePath('docs_4_x')).toBe('/api/content/pull/nuxt/33012/docs/4.x')
    expect(options.basePath('cli_4_x')).toBeUndefined()
    expect(options.basePath('examples')).toBeUndefined()
  })

  it('lets the agent load without opening the palette and forwards search options', async () => {
    const { palette, worker } = setup()
    const ready = vi.fn()
    const loading = palette.load().then(ready)
    await nextTick()
    expect(ready).not.toHaveBeenCalled()
    expect(worker.warmup).toHaveBeenCalledOnce()
    worker.status.value = 'ready'
    await loading
    await palette.search('nuxt', { limit: 6, fields: ['title'] })
    expect(worker.search).toHaveBeenCalledWith('nuxt', { limit: 6, fields: ['title'], snippet: { columns: ['content'] } })
  })
})
