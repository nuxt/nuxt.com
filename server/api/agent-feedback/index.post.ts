import { checkBotId } from 'botid/server'
import { deriveSecret } from 'nuxt/server'
import { count, eq } from 'drizzle-orm'

/** Per visitor and day. A real session rarely has more than a few reports; more is a loop or abuse. */
const DAILY_LIMIT = 10

/** One per visitor, day and problem: the same person resending a report updates nothing. */
async function getFingerprint(event: Parameters<typeof fingerprintInput>[0]): Promise<string> {
  const input = fingerprintInput(event)
  if (!input) return crypto.randomUUID()
  try {
    return await feedbackFingerprint(await deriveSecret('nuxt.com:agent-feedback-fingerprint'), input)
  } catch {
    return crypto.randomUUID()
  }
}

export default defineEventHandler(async (event) => {
  if (!useRuntimeConfig(event).agentFeedback.enabled) {
    throw createError({ statusCode: 503, statusMessage: 'Agent feedback is paused' })
  }

  const verification = await checkBotId()
  if (verification.isBot) {
    throw createError({ statusCode: 403, statusMessage: 'Forbidden' })
  }

  const report = await readValidatedBody(event, agentFeedbackReportSchema.parse)

  // `nuxt feedback` and the review page already replace private data with placeholders; this is the backstop.
  const privacy = findPrivacyIssues(report)
  if (privacy.length) {
    throw createError({ statusCode: 422, statusMessage: 'The report contains private data', data: { privacy } })
  }

  const fingerprint = await getFingerprint(event)
  const [sent] = await db.select({ total: count() }).from(schema.agentFeedback).where(eq(schema.agentFeedback.fingerprint, fingerprint))
  if ((sent?.total ?? 0) >= DAILY_LIMIT) {
    throw createError({ statusCode: 429, statusMessage: 'Too many reports today' })
  }

  const signature = agentFeedbackSignature(report)
  const { status, issueUrl } = await inheritedAgentFeedbackStatus(signature)
  await db.insert(schema.agentFeedback).values({
    product: report.product,
    module: report.module ?? null,
    triggerReason: report.triggerReason,
    title: report.title,
    signature,
    report,
    agent: report.agent,
    model: report.model,
    nuxtVersion: report.versions.nuxt ?? null,
    status,
    issueUrl,
    fingerprint
  }).onConflictDoNothing()

  const [similar] = await db.select({ total: count() }).from(schema.agentFeedback).where(eq(schema.agentFeedback.signature, signature))
  return { reports: similar?.total ?? 1 }
})
