import { describe, expect, it, vi } from 'vitest'
import { flushPromises } from '@vue/test-utils'

const sorts = ['recommended', 'stars', 'name'] as const
const parseSort = (value: string | undefined) => sorts.find(sort => sort === value) ?? 'recommended'

const expectPath = (fullPath: string) => vi.waitFor(() => expect(useRouter().currentRoute.value.fullPath).toBe(fullPath))

async function visit(path: string) {
  await useRouter().replace(path)
  await flushPromises()
  return useRoute()
}

describe('queryValue', () => {
  it('reads the first value of a query param', async () => {
    const route = await visit('/templates?q=a&q=b')
    expect(queryValue(route.query.q)).toBe('a')
    expect(queryValue(route.query.missing)).toBeUndefined()
  })
})

describe('useQueryParam', () => {
  it('parses the query param', async () => {
    await visit('/templates?sort=stars')
    expect(useQueryParam('sort', parseSort, { default: 'recommended' }).value).toBe('stars')

    await visit('/templates?sort=unknown')
    expect(useQueryParam('sort', parseSort, { default: 'recommended' }).value).toBe('recommended')
  })

  it('keeps the other params and the hash when it is written', async () => {
    await visit('/templates?q=auth&utm_source=x#list')
    const sort = useQueryParam('sort', parseSort, { default: 'recommended' })

    sort.value = 'name'

    await expectPath('/templates?q=auth&utm_source=x&sort=name#list')
    expect(sort.value).toBe('name')
  })

  it('leaves the default and empty values out of the URL', async () => {
    await visit('/templates?sort=stars&q=auth')
    const sort = useQueryParam('sort', parseSort, { default: 'recommended' })
    const q = useQueryParam('q', value => value ?? '')

    sort.value = 'recommended'
    await expectPath('/templates?q=auth')
    q.value = ''

    await expectPath('/templates')
  })

  it('removes the params it resets', async () => {
    await visit('/updates?page=3&category=release')
    const category = useQueryParam('category', value => value ?? 'all', { default: 'all', resets: ['page'] })

    category.value = 'tutorial'

    await expectPath('/updates?category=tutorial')
  })
})
