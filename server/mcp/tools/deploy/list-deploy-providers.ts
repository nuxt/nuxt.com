import { defineCachedFunction } from 'nitro/cache'
import { hash } from 'ohash'
import type { H3Event } from 'nitro/h3'
import type { DeployProvider } from '#shared/types'

const getResult = defineCachedFunction(async (_event: H3Event) => {
  const deployProviders = (await listByDir<DeployProvider>('/deploy')).filter(provider => provider.extension === '.md' && provider.path !== '/deploy')

  if (!deployProviders.length) {
    throw createError({ statusCode: 404, message: 'Deploy providers collection not found' })
  }

  return deployProviders.map(provider => ({
    title: provider.title,
    name: provider.title,
    path: provider.path,
    description: provider.description,
    logoSrc: provider.logoSrc,
    logoIcon: provider.logoIcon,
    category: provider.category,
    nitroPreset: provider.nitroPreset,
    website: provider.website,
    sponsor: provider.sponsor,
    url: `https://nuxt.com${provider.path}`
  }))
}, {
  name: 'mcp-list-deploy-providers',
  maxAge: 3600,
  swr: false,
  getKey: event => hash([getRequestURL(event).origin])
})

export default defineMcpTool({
  public: true,
  description: `Lists all Nuxt deployment providers and hosting platforms with Nitro presets, categories, and paths. Use get-deploy-provider for one provider's full guide.`,
  annotations: {
    readOnlyHint: true,
    openWorldHint: false
  },
  handler: () => getResult(useEvent())
})
