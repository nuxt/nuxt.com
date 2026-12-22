import { mockNuxtImport, mountSuspended, registerEndpoint } from '@nuxt/test-utils/runtime'
import { describe, expect, it, vi } from 'vitest'
import { defineComponent, h, ref } from 'vue'
import { navigationPath } from '#shared/utils/content'
import { MODULE_DOCS_NAMES } from '#shared/utils/module-docs'
import Search from '../../app/components/Search.vue'

const useSearchMock = vi.hoisted(() => vi.fn())
mockNuxtImport('useSearch', () => useSearchMock)

// One root per version, so the rendered paths tell which tree was fetched.
for (const version of ['3.x', '4.x'] as const) {
  registerEndpoint(navigationPath(version), () => [{ title: 'Docs', path: `/docs/${version}` }])
}

// Renders the roots of the tree, as the docs page reads them.
const NavigationRoots = defineComponent(async () => {
  const { data: navigation } = await useDocsNavigation()
  return () => h('p', { id: 'navigation-roots' }, (navigation.value ?? []).map(item => item.path).join(','))
})

describe('useDocsNavigation', () => {
  it('fetches the new version\'s navigation when the route switches version', async () => {
    const wrapper = await mountSuspended(NavigationRoots, {
      route: '/docs/4.x/getting-started/introduction'
    })
    const roots = () => wrapper.find('#navigation-roots').text()
    expect(roots()).toBe('/docs/4.x')

    await useRouter().push('/docs/3.x/getting-started/introduction')

    await vi.waitFor(() => expect(roots()).toBe('/docs/3.x'))
    wrapper.unmount()
  })

  it('keeps search unfiltered until docs navigation succeeds on reopen', async () => {
    clearNuxtData('navigation:4.x')
    const restore = registerEndpoint(navigationPath('4.x'), () => [])
    const { open } = useContentSearch()
    const status = ref('idle')
    const navigation = vi.fn(async () => [{
      title: 'Modules',
      path: '/modules',
      children: [{ title: 'Nuxt Icon', path: '/modules/icon' }]
    }])
    useSearchMock.mockReturnValue({ status, navigation })
    const wrapper = await mountSuspended(Search, {
      route: '/',
      global: {
        stubs: {
          UContentSearch: { props: ['navigation'], template: '<div>{{ navigation.map(item => item.path).join(",") }}</div>' }
        }
      }
    })
    expect(navigation).not.toHaveBeenCalled()
    open.value = true
    status.value = 'loading'
    status.value = 'ready'
    await vi.waitFor(() => expect(useNuxtData('navigation:4.x').data.value).toEqual([]))
    expect(navigation).toHaveBeenCalledWith(MODULE_DOCS_NAMES.map(name => `module_${name}`))
    expect(wrapper.text()).toBe('')

    restore()
    open.value = false
    await nextTick()
    open.value = true
    await vi.waitFor(() => expect(wrapper.text()).toBe('/docs/4.x,/modules/icon'))
    open.value = false
    wrapper.unmount()
  })

  it('returns search results before module navigation resolves', async () => {
    const results = vi.fn()
    const hits = [{ id: '/docs/4.x', title: 'Docs' }]
    useSearchMock.mockReturnValue({ status: ref('ready'), navigation: () => new Promise(() => {}), search: async () => hits })
    const UContentSearch = defineComponent({
      props: ['search'],
      mounted() { this.search('Docs').then(results) },
      render: () => null
    })
    const wrapper = await mountSuspended(Search, { global: { stubs: { UContentSearch } } })
    await vi.waitFor(() => expect(results).toHaveBeenCalledWith(hits))
    wrapper.unmount()
  })
})
