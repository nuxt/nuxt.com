/** The block a project adds to its `AGENTS.md` to opt in, and that `nuxt dev` could keep in sync. */
export default defineEventHandler((event) => {
  // Paused: agents following the block get nothing and carry on, as with Next.js' gate.
  if (!useRuntimeConfig(event).agentFeedback.enabled) {
    setResponseStatus(event, 204)
    return ''
  }
  setResponseHeader(event, 'content-type', 'text/markdown; charset=utf-8')
  return agentFeedbackAgentsBlock()
})
