// Agent intents are what the docs team reads, so MCP calls that carry one skip the 30% info sampling.
export default defineNitroPlugin((nitroApp) => {
  nitroApp.hooks.hook('evlog:emit:keep', (ctx) => {
    const mcp = ctx.context.mcp as { tool?: { intent?: string } } | undefined
    if (mcp?.tool?.intent) ctx.shouldKeep = true
  })
})
