import { z } from 'zod'
import { searchIndex } from '../../../../layers/nuxi/agent/lib/docs-index'
import { getServerDocsIndex } from '../../../utils/mcp-docs-index'
import type { CliDocVersion } from '#shared/utils/cli'

const inputSchema = z.object({
  query: z.string().min(2).describe('Keywords, API names, config keys, or error excerpt'),
  version: z.enum(['3.x', '4.x', '5.x']).optional().default('4.x').describe('Docs version'),
  scope: z.enum(['all', 'docs', 'deploy', 'modules', 'blog', 'examples', 'errors']).optional().default('all').describe('Section filter')
})

function scopePrefix(scope: z.output<typeof inputSchema>['scope'], version: CliDocVersion): string | undefined {
  switch (scope) {
    case 'all': return undefined
    case 'docs': return `/docs/${version}/`
    case 'examples': return '/docs/examples/'
    case 'errors': return `/docs/${version}/errors/`
    default: return `/${scope}/`
  }
}

export default defineMcpTool({
  public: true,
  description: 'Full-text keyword search across Nuxt docs (v3-v5, Nostics errors, CLI), examples, deploy guides, hosted module docs, and blog posts. Use first for Nuxt questions (keywords, not sentences); call get-documentation-page directly for known paths (e.g. /docs/4.x/directory-structure/server).',
  inputSchema: inputSchema.meta({ examples: [
    { query: 'useFetch enabled' },
    { query: 'cloudflare preset', scope: 'deploy' }
  ] }),
  annotations: {
    readOnlyHint: true,
    openWorldHint: false
  },
  async handler({ query, version = '4.x', scope = 'all' }) {
    const index = await getServerDocsIndex(version)
    const results = searchIndex(index, query, { limit: 6, perSectionChars: 1800, prefix: scopePrefix(scope, version) })
    return results.length
      ? { results }
      : { results, hint: 'No match. Try shorter keywords, an API name, or another version/scope.' }
  }
})
