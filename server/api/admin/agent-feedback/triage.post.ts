/** Sets the triage status of every report in a group. */
export default defineEventHandler(async (event) => {
  await requireAdminUserSession(event)
  return { updated: await triageAgentFeedbackGroup(await readValidatedBody(event, agentFeedbackTriageSchema.parse)) }
})
