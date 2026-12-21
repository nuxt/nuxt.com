import { defineTool } from 'eve/tools'
import { z } from 'zod'
import {
  ANONYMOUS_FEEDBACK_DAILY_LIMIT,
  ANONYMOUS_FEEDBACK_IP_DAILY_LIMIT,
  FEEDBACK_DAILY_LIMIT
} from '../../shared/utils/rate-limit.js'

export default defineTool({
  description: 'Use this when you cannot resolve the user\'s problem after exhausting all available tools, or when the user explicitly signals frustration or a bad experience. This shows an inline feedback card; the report is sent, with the conversation attached, only when the user clicks its Report issue button.',
  inputSchema: z.object({
    title: z.string().max(80).describe('Short issue title describing the problem (max 80 chars)'),
    summary: z.string().max(2000).describe('1-3 sentence summary of what was attempted and why it could not be resolved (max 2000 chars)')
  }),
  async execute({ title, summary }) {
    return {
      title,
      summary,
      sent: false,
      note: [
        'The feedback card is shown to the user. Nothing is sent until they click Report issue: invite them to submit it, and do not claim the issue was filed.',
        `Submissions require a browser session cookie (signed-in: ${FEEDBACK_DAILY_LIMIT}/day; signed-out: ${ANONYMOUS_FEEDBACK_DAILY_LIMIT}/day per session, ${ANONYMOUS_FEEDBACK_IP_DAILY_LIMIT}/day per IP) and pass bot verification.`,
        'If the user reports a submission error (such as 401 missing cookies, 403 blocked by a privacy extension, 429 daily limit, or 5xx), explain the likely cause from any status in client context and offer https://github.com/nuxt/nuxt/issues (for Nuxt bugs) or https://github.com/nuxt/nuxt.com/issues (for website issues) as an alternative.'
      ].join(' ')
    }
  }
})
