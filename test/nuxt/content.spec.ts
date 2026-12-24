import { registerEndpoint } from '@nuxt/test-utils/runtime'
import { describe, expect, it, onTestFinished } from 'vitest'
import { navPageFromPath, findTitleTemplate } from '../../app/utils/content'
import type { NavigationItem } from '@nuxt/content'

registerEndpoint('/api/l10n/fr/get/docs/4.x/guide', () => ({ data: { title: 'Guide FR' } }))
registerEndpoint('/api/content/pull/nuxt/42/docs/4.x/get/docs/4.x/guide', () => ({ data: { title: 'Guide PR' } }))

it('reads the same path from the localized and pull preview endpoints', async () => {
  const locale = useDocsLocale()
  const pull = usePullPreview()
  onTestFinished(() => {
    locale.value = undefined
    pull.value = null
  })
  locale.value = 'fr'
  expect((await useContent('docs:4.x').get('/docs/4.x/guide'))?.data.title).toBe('Guide FR')
  locale.value = undefined
  pull.value = { repo: 'nuxt', number: 42 }
  expect((await useContent('docs:4.x').get('/docs/4.x/guide'))?.data.title).toBe('Guide PR')
})

describe('utils/content', () => {
  describe('navPageFromPath', () => {
    it('should find page at root level', () => {
      const tree: NavigationItem[] = [
        { title: 'Blog', path: '/blog', stem: 'blog' },
        { title: 'Team', path: '/team', stem: 'team' }
      ]
      const result = navPageFromPath('/blog', tree)
      expect(result).toEqual({ title: 'Blog', path: '/blog', stem: 'blog' })
    })

    it('should find page in nested children', () => {
      const tree: NavigationItem[] = [
        {
          title: 'Docs',
          path: '/docs/4.x',
          stem: 'docs/4.x',
          children: [
            { title: 'Introduction', path: '/docs/4.x/getting-started/introduction', stem: 'docs/4.x/1.getting-started/01.introduction' }
          ]
        }
      ]
      const result = navPageFromPath('/docs/4.x/getting-started/introduction', tree)
      expect(result).toEqual({ title: 'Introduction', path: '/docs/4.x/getting-started/introduction', stem: 'docs/4.x/1.getting-started/01.introduction' })
    })

    it('should find page in deeply nested structure', () => {
      const tree: NavigationItem[] = [
        {
          title: 'Docs',
          path: '/docs/4.x',
          stem: 'docs/4.x',
          children: [
            {
              title: 'API',
              path: '/docs/4.x/api',
              stem: 'docs/4.x/4.api',
              children: [
                {
                  title: 'Composables',
                  path: '/docs/4.x/api/composables',
                  stem: 'docs/4.x/4.api/2.composables',
                  children: [
                    { title: 'useFetch', path: '/docs/4.x/api/composables/use-fetch', stem: 'docs/4.x/4.api/2.composables/use-fetch' }
                  ]
                }
              ]
            }
          ]
        }
      ]
      const result = navPageFromPath('/docs/4.x/api/composables/use-fetch', tree)
      expect(result).toEqual({ title: 'useFetch', path: '/docs/4.x/api/composables/use-fetch', stem: 'docs/4.x/4.api/2.composables/use-fetch' })
    })

    it('should return undefined for non-existent path', () => {
      const tree: NavigationItem[] = [
        { title: 'Blog', path: '/blog', stem: 'blog' }
      ]
      const result = navPageFromPath('/non-existent', tree)
      expect(result).toBeUndefined()
    })

    it('should handle empty tree', () => {
      const result = navPageFromPath('/docs', [])
      expect(result).toBeUndefined()
    })
  })

  describe('findTitleTemplate', () => {
    it('should return default template when page has no path', () => {
      const page = { value: { path: undefined } } as any
      const navigation = { value: [] } as any
      const result = findTitleTemplate(page, navigation, '/docs/4.x')
      expect(result).toBe('%s · Nuxt')
    })

    it('should use page titleTemplate if available', () => {
      const page = { value: { path: '/test', data: { titleTemplate: '%s | Custom' } } } as any
      const navigation = { value: [] } as any
      const result = findTitleTemplate(page, navigation, '/docs/4.x')
      expect(result).toBe('%s | Custom')
    })

    it('should return default template when no matching navigation found', () => {
      const page = { value: { path: '/docs/4.x/guide/introduction' } } as any
      const navigation = { value: [] } as any
      const result = findTitleTemplate(page, navigation, '/docs/4.x')
      expect(result).toBe('%s · Nuxt')
    })

    it('should find titleTemplate from parent in navigation tree', () => {
      const page = { value: { path: '/docs/4.x/getting-started/introduction' } } as any
      const navigation = {
        value: [
          {
            title: 'Docs',
            path: '/docs/4.x',
            stem: 'docs/4.x',
            titleTemplate: null,
            children: [
              {
                title: 'Get Started',
                titleTemplate: '%s · Get Started with Nuxt',
                path: '/docs/4.x/getting-started',
                stem: 'docs/4.x/1.getting-started',
                children: [
                  { title: 'Introduction', path: '/docs/4.x/getting-started/introduction', stem: 'docs/4.x/1.getting-started/01.introduction', titleTemplate: null }
                ]
              }
            ]
          }
        ]
      } as any
      const result = findTitleTemplate(page, navigation, '/docs/4.x')
      expect(result).toBe('%s · Get Started with Nuxt')
    })

    it('should handle v4 docs paths with version cleaning', () => {
      const page = { value: { path: '/docs/4.x/api/composables/use-fetch' } } as any
      const navigation = {
        value: [
          {
            title: 'Docs',
            path: '/docs/4.x',
            stem: 'docs/4.x',
            titleTemplate: null,
            children: [
              {
                title: 'API',
                titleTemplate: '%s · Nuxt API',
                path: '/docs/4.x/api',
                stem: 'docs/4.x/4.api',
                children: [
                  {
                    title: 'Composables',
                    titleTemplate: '%s · Nuxt Composables',
                    path: '/docs/4.x/api/composables',
                    stem: 'docs/4.x/4.api/2.composables',
                    children: [
                      { title: 'useFetch', path: '/docs/4.x/api/composables/use-fetch', stem: 'docs/4.x/4.api/2.composables/use-fetch', titleTemplate: null }
                    ]
                  }
                ]
              }
            ]
          }
        ]
      } as any
      const result = findTitleTemplate(page, navigation, '/docs/4.x')
      expect(result).toBe('%s · Nuxt Composables')
    })
  })
})
