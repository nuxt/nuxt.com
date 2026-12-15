import { describe, expect, it } from 'vitest'
import { absoluteLinks, replySources } from '../../layers/nuxi/agent/lib/slack/reply'

describe('absoluteLinks', () => {
  it('makes root-relative links absolute, outside code', () => {
    const reply = [
      'See [`useState`](/docs/4.x/api/composables/use-state#usage) and [Pinia](https://pinia.vuejs.org).',
      'Inline `[x](/not-a-link)` stays, so does a [protocol-relative](//cdn.example.com/a.js) link.',
      '```md',
      '[docs](/docs/4.x)',
      '```',
      'Then [deploy](/deploy/vercel).'
    ].join('\n')
    expect(absoluteLinks(reply)).toBe([
      'See [`useState`](https://nuxt.com/docs/4.x/api/composables/use-state#usage) and [Pinia](https://pinia.vuejs.org).',
      'Inline `[x](/not-a-link)` stays, so does a [protocol-relative](//cdn.example.com/a.js) link.',
      '```md',
      '[docs](/docs/4.x)',
      '```',
      'Then [deploy](https://nuxt.com/deploy/vercel).'
    ].join('\n'))
  })
})

describe('replySources', () => {
  it('lists linked nuxt.com pages once each, as absolute links, then pages read but not linked', () => {
    const reply = 'Use [`useState`](/docs/4.x/api/composables/use-state#usage) for shared state; '
      + 'see also [state management](https://nuxt.com/docs/4.x/getting-started/state-management) and '
      + '[useState again](/docs/4.x/api/composables/use-state), or <https://pinia.vuejs.org|Pinia>.'
    expect(replySources(reply, ['/docs/4.x/getting-started/state-management', '/docs/4.x/guide/concepts/rendering'])).toEqual([
      { label: 'useState', url: 'https://nuxt.com/docs/4.x/api/composables/use-state' },
      { label: 'state management', url: 'https://nuxt.com/docs/4.x/getting-started/state-management' },
      { label: 'Rendering', url: 'https://nuxt.com/docs/4.x/guide/concepts/rendering' }
    ])
  })

  it('reads Slack-style links and ignores pages outside the docs, modules, blog and deploy sections', () => {
    expect(replySources('<https://nuxt.com/modules/pinia|Pinia module> · [Home](/) · [Showcase](/showcase)', [])).toEqual([
      { label: 'Pinia module', url: 'https://nuxt.com/modules/pinia' }
    ])
  })

  it('lists a page read with a relative or .md path under the path read_page reads', () => {
    expect(replySources('No links here.', ['docs/4.x/guide/concepts/rendering.md', 'https://nuxt.com/docs/getting-started/installation#prerequisites'])).toEqual([
      { label: 'Rendering', url: 'https://nuxt.com/docs/4.x/guide/concepts/rendering' },
      { label: 'Installation', url: 'https://nuxt.com/docs/4.x/getting-started/installation' }
    ])
  })

  it('counts an unversioned docs link and the versioned page read_page read as one source', () => {
    expect(replySources('See [Installation](/docs/getting-started/installation).', ['/docs/getting-started/installation'])).toEqual([
      { label: 'Installation', url: 'https://nuxt.com/docs/4.x/getting-started/installation' }
    ])
  })

  it('keeps example links unversioned, as nuxt.com serves them', () => {
    expect(replySources('See [Hello world](/docs/examples/hello-world).', ['/docs/examples/hello-world'])).toEqual([
      { label: 'Hello world', url: 'https://nuxt.com/docs/examples/hello-world' }
    ])
  })

  it('counts a version root and the introduction page it redirects to as one source', () => {
    expect(replySources('See [the docs](/docs/4.x) and [Introduction](/docs/4.x/getting-started/introduction).', ['/docs/getting-started'])).toEqual([
      { label: 'the docs', url: 'https://nuxt.com/docs/4.x/getting-started/introduction' }
    ])
  })

  it('keeps at most four sources and none for a reply without nuxt.com pages', () => {
    const reply = [1, 2, 3, 4, 5].map(n => `[p${n}](/docs/4.x/p${n})`).join(' ')
    expect(replySources(reply, [])).toHaveLength(4)
    expect(replySources('Run `npx nuxi@latest init`.', [])).toEqual([])
  })
})
