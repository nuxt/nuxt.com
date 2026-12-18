import { $fetch } from 'ofetch'
import { z } from 'zod'

const inputSchema = z.object({
  files: z.record(z.string(), z.string().nullable()).optional().describe('Paths inside the project ("app/app.vue") to their full text, or null to delete a starter file'),
  nuxt: z.union([z.literal(4), z.literal(5)]).optional().describe('5 for the Nuxt 5 nightly starter; Nuxt 4 when left out'),
  repo: z.string().optional().describe('Web URL of a public repository directory to start from, such as "https://github.com/nuxt/examples/tree/main/examples/hello-world"'),
  ref: z.string().optional().describe('A branch, tag or commit of repo'),
  open: z.array(z.string()).optional().describe('Files the editor opens as tabs, such as ["nuxt.config.ts", "app/app.vue"]; the first is shown. Without it, the files sent that differ from the starter, else app/app.vue'),
  preview: z.string().optional().describe('The path the preview opens on, such as "/about"; "/" when left out')
})

export default defineMcpTool({
  public: true,
  description: `Creates a Nuxt Playground (play.nuxt.com) share link: a URL that opens a Nuxt project running in the browser, with an editor, a terminal and a live preview. Nothing is stored: the files are in the URL.

WHEN TO USE: Use this tool when the user wants something runnable to share or open:
- "Make a reproduction of this bug" - a minimal project for an issue on nuxt/nuxt or a module
- "Give me a playground link for this component" - a small demo
- "Can you show this working?" - code someone can open and edit

PARAMETERS: files (the files that differ from Nuxt's minimal starter, which has app/app.vue rendering <NuxtWelcome />, nuxt.config.ts, package.json, tsconfig.json and public/). Keys are paths inside the project without a leading slash, such as "app/app.vue", "app/pages/index.vue" or "server/api/hello.ts"; values are the full text, or null to delete a starter file. To add packages or modules, send the whole package.json and nuxt.config.ts; they install when the link opens. nuxt: 5 for the Nuxt 5 nightly, Nuxt 4 when left out. repo and ref: start from a directory of a public GitHub, GitLab, Codeberg or Bitbucket repository instead, by its web URL; files are then what differs from it. open: the files the editor opens, the first shown; put the file that shows the bug first. Without it, the files sent that differ from the starter open, in path order, or app/app.vue when none do. preview: the path the preview opens on, such as "/about".

OUTPUT: The share link, to give to the user as is.`,
  inputSchema: inputSchema.meta({ examples: [
    { files: { 'app/app.vue': '<script setup lang="ts">\nconst count = useState(\'count\', () => 0)\n</script>\n\n<template>\n  <button @click="count++">{{ count }}</button>\n</template>\n' } },
    { files: { 'app/app.vue': '<template>\n  <NuxtPage />\n</template>\n', 'app/pages/about.vue': '<template>\n  <h1>About</h1>\n</template>\n' }, open: ['app/pages/about.vue', 'app/app.vue'], preview: '/about' },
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
