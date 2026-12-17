import { z } from 'zod'
import { docsInstanceKey } from '#shared/utils/content'
import type { DocVersion } from '#shared/utils/docs'

const inputSchema = z.object({
  topic: z.string().describe('Describe what you want to learn about (e.g., "server-side rendering", "data fetching", "routing")'),
  version: z.enum(['3.x', '4.x', '5.x']).optional().describe('Documentation version to search (defaults to 4.x)')
})

export default defineMcpPrompt({
  public: true,
  description: 'Find the best Nuxt documentation for a specific topic or feature',
  inputSchema,
  async handler({ topic, version = '4.x' }) {
    const allDocs = await listInstancePages(docsInstanceKey(version as DocVersion))

    const allPages = allDocs.map(doc => ({
      title: doc.title,
      path: doc.path,
      description: doc.description,
      version,
      url: `https://nuxt.com${doc.path}`
    }))

    return {
      messages: [
        {
          role: 'user' as const,
          content: {
            type: 'text' as const,
            text: `Help me find the best Nuxt documentation for this topic: "${topic}". Here are all available documentation pages. Please identify the most relevant pages based on their titles and descriptions, then use get-documentation-page to retrieve the full content of the most relevant ones: ${JSON.stringify(allPages, null, 2)}`
          }
        }
      ]
    }
  }
})
