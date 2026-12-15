import { z } from 'zod'
import { defineNuxtTool } from '../lib/define-nuxt-tool.js'

export default defineNuxtTool({
  description: 'Search GitHub Issues across the Nuxt ecosystem (nuxt, nuxt-modules, nuxt-content orgs). Use when the user shares an error message, stack trace, or debugging question. Returns matching issues with status, labels, and body excerpts. Much faster and cheaper than web search for Nuxt-specific bugs.',
  inputSchema: z.object({
    query: z.string().trim().min(1).describe('Error message, keyword, or search term'),
    repo: z.string().optional().describe('Scope to a specific repo (e.g. "nuxt/nuxt", "nuxt/ui"). Omit to search all Nuxt orgs.'),
    state: z.enum(['open', 'closed', 'all']).optional().describe('Filter by issue state')
  }),
  path: '/api/internal/github/search-issues',
  label: { start: ({ query, repo }) => `Searching ${repo ?? 'Nuxt'} issues for “${query}”` }
})
