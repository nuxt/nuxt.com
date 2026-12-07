/** Sets the triage status of every report in a group. */
export default defineEventHandler(async (event) => {
  const { user } = await requireAdminUserSession(event)
  const input = await readValidatedBody(event, agentFeedbackTriageSchema.parse)
  const updated = await triageAgentFeedbackGroup(input)
  if (!updated) throw createError({ statusCode: 404, statusMessage: 'No reports with this signature' })
  console.log(`[agent-feedback] admin ${user.username} marked ${updated} report(s) ${input.status}`)
  return { updated }
})
