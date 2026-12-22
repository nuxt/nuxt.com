import type { ContentInstance, NavigationItem } from '@nuxt/content'
import { createComarkSource } from '#agent-discovery/comark'
import { AGENT_DOC_VERSIONS } from '#shared/utils/docs'

/**
 * Content source for nuxt-agent-discovery, bridging the comark instances.
 *
 * The module's comark adapter works on one content surface; nuxt.com serves
 * several instances (see `server/utils/content/instances.ts`). This facade
 * routes `get()` to the instance owning the path and merges every instance's
 * navigation for `list()`/`firstLeaf()` (the cli reference grafted into its
 * docs version through the same `docTree()` the UI navigation uses), so the
 * adapter's document pipeline (markdown rendering, link absolutization, the
 * `agent-discovery:document` hook) stays byte-identical with `/raw/**.md`.
 */

/** Return only the items with a route of their own (see `isContentRoute`). */
function prune(items: NavigationItem[]): NavigationItem[] {
  return items
    .filter(item => !item.path || isContentRoute(item.path))
    .map(item => (item.children?.length ? { ...item, children: prune(item.children) } : item))
}

const facade = {
  async navigation() {
    const [site, examplesContent, versions, moduleDocs] = await Promise.all([
      getInstanceAtHead('site').then(content => content.navigation()),
      getInstanceAtHead('examples').catch(() => null),
      // Examples are left out of the version trees
      Promise.all(AGENT_DOC_VERSIONS.map(version => docTree(version, { withExamples: false }).catch(() => [] as NavigationItem[]))),
      moduleDocsTrees()
    ])

    const examples = examplesContent ? findByPath(await examplesContent.navigation(), '/docs/examples') : undefined

    return [
      ...prune(site),
      ...versions.flat(),
      ...(examples ? [examples] : []),
      ...moduleDocs
    ]
  },
  async get(path: string) {
    const content = await getInstanceAtHead(instanceFromPagePath(path))
    return content.get(path)
  }
} as ContentInstance

export default createComarkSource(() => facade)
