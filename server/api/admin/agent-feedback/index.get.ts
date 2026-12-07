/** Agent feedback grouped by problem, for the admin page. */
export default defineEventHandler(async (event) => {
  await requireAdminUserSession(event)
  return listAgentFeedbackGroups(await getValidatedQuery(event, agentFeedbackGroupsQuerySchema.parse))
})
