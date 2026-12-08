import { z } from 'zod'
import { AGENT_FEEDBACK_BUILDERS, AGENT_FEEDBACK_MODES, AGENT_FEEDBACK_PRODUCTS, AGENT_FEEDBACK_REASONING_EFFORTS, AGENT_FEEDBACK_REASONS, AGENT_FEEDBACK_SCHEMA_VERSION } from './agent-feedback'

// Kept apart from `agent-feedback.ts` so the review page, which imports that file, does not ship zod.

const text = (max: number) => z.string().trim().min(1).max(max)

export const agentFeedbackReportSchema = z.strictObject({
  schemaVersion: z.literal(AGENT_FEEDBACK_SCHEMA_VERSION),
  product: z.enum(AGENT_FEEDBACK_PRODUCTS),
  /** npm package name, only for `product: 'module'`. */
  module: z.string().trim().regex(/^(@[\w.-]+\/)?[\w.-]+$/).max(100).optional(),
  /** A nuxt.com docs path, such as `/docs/4.x/guide/directory-structure/app/pages`, when docs are involved. */
  docsPath: z.string().trim().regex(/^\/[\w./-]*$/).max(200).optional(),
  triggerReason: z.enum(AGENT_FEEDBACK_REASONS),
  title: text(100),
  setup: z.strictObject({
    mode: z.enum(AGENT_FEEDBACK_MODES),
    builder: z.enum(AGENT_FEEDBACK_BUILDERS),
    relevantFeatures: z.array(text(32)).max(3).optional()
  }),
  steps: z.array(text(240)).min(1).max(4),
  observed: z.array(text(160)).min(1).max(3),
  expected: text(200),
  comparison: text(180).optional(),
  frequency: z.enum(['once', 'reproduced']),
  outcome: z.enum(['blocked', 'worked-around', 'resolved']),
  versions: z.strictObject({
    nuxt: text(64).optional(),
    nitro: text(64).optional(),
    cli: text(64).optional(),
    module: text(64).optional()
  }),
  agent: text(64),
  agentVersion: text(64),
  model: text(100),
  reasoningEffort: z.enum(AGENT_FEEDBACK_REASONING_EFFORTS)
}).refine(report => report.product !== 'module' || report.module, {
  message: 'Set `module` to the npm package name when `product` is `module`.',
  path: ['module']
})

export type AgentFeedbackReport = z.infer<typeof agentFeedbackReportSchema>
