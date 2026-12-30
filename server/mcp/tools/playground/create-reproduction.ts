import { $fetch } from 'ofetch'
import { z } from 'zod'

const inputSchema = z.object({
  files: z.record(z.string(), z.string().nullable()).optional().describe('Project-relative paths (e.g. "app/app.vue") to full file text, or null to delete a starter file'),
  nuxt: z.literal([4, 5]).optional().describe('Starter major version: 5 for Nuxt 5 nightly (default: 4)'),
  repo: z.string().optional().describe('Public GitHub, GitLab, Codeberg, or Bitbucket directory URL to start from'),
  ref: z.string().optional().describe('Branch, tag, or commit of repo'),
  open: z.array(z.string()).optional().describe('Editor tab paths (first shown; defaults to sent files or app/app.vue)'),
  preview: z.string().optional().describe('Initial preview path (default: "/")')
})

export default defineMcpTool({
  public: true,
  description: 'Creates a play.nuxt.com share link running a Nuxt project in the browser (files live in the URL). Pass only files differing from the minimal starter (app/app.vue, nuxt.config.ts, package.json, tsconfig.json, public/); send full package.json and nuxt.config.ts to add packages.',
  inputSchema: inputSchema.meta({ examples: [
    { files: { 'app/app.vue': '<template><h1>Hello</h1></template>' } },
    { repo: 'https://github.com/nuxt/examples/tree/main/examples/hello-world', nuxt: 5 }
  ] }),
  annotations: {
    readOnlyHint: true,
    openWorldHint: true
  },
  async handler(body) {
    // play.nuxt.com builds the link, so it stays in the format the playground reads.
    try {
      // Without files or a repo, the link is the bare starter, which the API wants as files: {}.
      return await $fetch<{ url: string }>('https://play.nuxt.com/api/share', { method: 'POST', body: body.repo ? body : { ...body, files: body.files ?? {} } })
    } catch (error: unknown) {
      const err = error as Error & { statusCode?: number, data?: { message?: string } }
      throw createError({ statusCode: err.statusCode ?? 502, message: err.data?.message ?? `play.nuxt.com could not create the link: ${err.message}` })
    }
  }
})
