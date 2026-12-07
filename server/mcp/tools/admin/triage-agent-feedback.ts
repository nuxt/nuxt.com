export default defineMcpTool({
  description: `Sets the triage status of a group of agent feedback reports, found with \`list-agent-feedback\`.

WHEN TO USE: After reading a group. \`issue\`: a GitHub issue now tracks it; \`duplicate\`: an existing issue already covers it; both need \`issueUrl\`. \`triaged\`: seen, worth keeping, no issue yet. \`dismissed\`: not actionable. \`new\`: undo. Later reports of the same problem join the group's status, so a dismissed problem does not come back as new.

This tool never files issues. To file one, give the maintainer the \`issueDraft.url\` from \`list-agent-feedback\` with \`includeReport\`, then call this tool with the issue URL they created.`,
  inputSchema: agentFeedbackTriageSchema.shape,
  annotations: {
    readOnlyHint: false,
    destructiveHint: false,
    idempotentHint: true,
    openWorldHint: false
  },
  enabled: event => isMcpAdmin(event),
  async handler(input) {
    const parsed = agentFeedbackTriageSchema.safeParse(input)
    if (!parsed.success) throw createError({ statusCode: 400, statusMessage: parsed.error.issues.map(issue => issue.message).join('\n') })
    const updated = await triageAgentFeedbackGroup(parsed.data)
    if (!updated) throw createError({ statusCode: 404, statusMessage: 'No reports with this signature' })
    return { updated, status: parsed.data.status }
  }
})
