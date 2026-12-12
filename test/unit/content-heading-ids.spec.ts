import { parseMarkdown } from 'comark'
import type { TocLink } from 'comark/plugins/toc'
import { describe, expect, it } from 'vitest'
import { comarkPlugins } from '../../server/utils/content/plugins'

async function parse(markdown: string) {
  const tree = await parseMarkdown(markdown, { plugins: comarkPlugins })
  const ids = tree.nodes
    .filter((node): node is [string, Record<string, unknown>] => Array.isArray(node) && /^h[1-6]$/.test(node[0] as string))
    .map(node => node[1].id)
  const meta = tree.meta as { toc: { links: TocLink[] }, headingAliases?: Record<string, string> }
  const flatten = (links: TocLink[]): Array<Pick<TocLink, 'id' | 'text'>> => links.flatMap(({ id, text, children }) => [{ id, text }, ...flatten(children ?? [])])
  return { ids, toc: flatten(meta.toc.links), aliases: meta.headingAliases, nodes: tree.nodes }
}

describe('headingIds', () => {
  it('should leave badges out of heading ids and table of contents labels', async () => {
    const { ids, toc, aliases } = await parse([
      '## Server Alias :badge[v4.3]{color="info" size="xs" class="align-middle"}',
      '### Server plugins :badge[once]{color="info" class="align-middle"} :badge[Nitro]{color="neutral" size="xs" class="align-middle"}'
    ].join('\n\n'))

    expect(ids).toEqual(['server-alias', 'server-plugins'])
    expect(toc).toEqual([{ id: 'server-alias', text: 'Server Alias' }, { id: 'server-plugins', text: 'Server plugins' }])
    expect(aliases).toEqual({ 'server-alias-v43': 'server-alias', 'server-plugins-once-nitro': 'server-plugins' })
  })

  it('should keep the text of other inline elements next to a badge', async () => {
    const { ids, toc } = await parse('### `defineHandler` :badge[Nitro]\n\n## Read **all** of it :badge[v4.3]')

    expect(ids).toEqual(['definehandler', 'read-all-of-it'])
    expect(toc).toEqual([{ id: 'definehandler', text: 'defineHandler' }, { id: 'read-all-of-it', text: 'Read all of it' }])
  })

  it('should keep the badge in the rendered heading', async () => {
    const { nodes } = await parse('## Presets :badge[Nitro]{color="neutral"}')

    expect(nodes[0]).toEqual(['h2', { id: 'presets' }, 'Presets ', ['badge', { color: 'neutral' }, 'Nitro']])
  })

  it('should leave headings without badges alone', async () => {
    const { ids, aliases } = await parse('### `addServerHandler`\n\n## Icon :icon{name="i-lucide-x"} heading\n\n## Text v4.3')

    expect(ids).toEqual(['addserverhandler', 'icon-heading', 'text-v43'])
    expect(aliases).toBeUndefined()
  })

  it('should keep explicit ids', async () => {
    const { ids, toc, aliases } = await parse('## Server Alias :badge[v4.3] {#alias}\n\n## Server Types :badge[v4.3] {#server-types-v43}')

    expect(ids).toEqual(['alias', 'server-types-v43'])
    expect(toc).toEqual([{ id: 'alias', text: 'Server Alias' }, { id: 'server-types-v43', text: 'Server Types' }])
    expect(aliases).toBeUndefined()
  })

  it('should keep the ids of component and HTML headings', async () => {
    const { ids, aliases } = await parse('::h2{id="custom"}\nServer :badge[v4.3]\n::\n\n<h2 id="html-heading">Server Types :badge[v4.3]</h2>')

    expect(ids).toEqual(['custom', 'html-heading'])
    expect(aliases).toBeUndefined()
  })

  it('should rename a heading whose old id is written on another element', async () => {
    const { nodes, aliases } = await parse('Other {#server-v43}\n\n## Server :badge[v4.3]')

    expect((nodes[1] as [string, Record<string, unknown>])[1].id).toBe('server')
    expect(aliases).toEqual({ 'server-v43': 'server' })
  })

  it('should not reuse the id of another heading', async () => {
    const { ids, toc } = await parse('## Presets :badge[Nitro]\n\n## Presets\n\n## Presets :badge[v5]')

    expect(ids).toEqual(['presets-1', 'presets', 'presets-2'])
    expect(toc.map(link => link.id)).toEqual(ids)
  })
})
