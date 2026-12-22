import { defineTool } from 'eve/tools'
import { z } from 'zod'

const PLAY_ORIGIN = 'https://play.nuxt.com'
const PLAY_SHARE_API = `${PLAY_ORIGIN}/api/share`

function isPlayNuxtUrl(value: unknown): value is string {
  if (typeof value !== 'string' || !value) return false
  try {
    return new URL(value).origin === PLAY_ORIGIN
  } catch {
    return false
  }
}

const inputSchema = z.object({
  title: z.string().optional().describe('Short display title for the playground card (e.g. "Nuxt Fonts with Geist Mono")'),
  files: z.record(z.string(), z.string().nullable()).optional().describe('Paths inside the project ("app/app.vue") to their full text, or null to delete a starter file'),
  nuxt: z.union([z.literal(4), z.literal(5)]).optional().describe('5 for the Nuxt 5 nightly starter; Nuxt 4 when left out'),
  repo: z.string().optional().describe('Web URL of a public repository directory to start from, such as "https://github.com/nuxt/examples/tree/main/examples/hello-world"'),
  ref: z.string().optional().describe('A branch, tag or commit of repo'),
  open: z.array(z.string()).optional().describe('Files the editor opens as tabs, such as ["nuxt.config.ts", "app/app.vue"]; the first is shown. Without it, the files sent that differ from the starter, else app/app.vue'),
  preview: z.string().optional().describe('The path the preview opens on, such as "/about"; "/" when left out')
})

export default defineTool({
  description: `Creates a Nuxt Playground (play.nuxt.com) share link: a URL that opens a Nuxt project running in the browser, with an editor, a terminal and a live preview, and displays a card to open it. Nothing is stored: the files are in the URL.

Use this tool whenever the user wants something runnable to share or open:
- A minimal bug reproduction for an issue on nuxt/nuxt or a module
- A live demo or playground link for a component, composable, module or Nuxt feature
- Opening a public GitHub, GitLab, Codeberg or Bitbucket repository directory in play.nuxt.com

Parameters:
- title: short display title for the playground card.
- files: only the files that differ from Nuxt's minimal starter (app/app.vue, nuxt.config.ts, package.json, tsconfig.json, public/). Keys are paths without a leading slash (e.g. "app/app.vue", "app/pages/index.vue", "server/api/hello.ts"); values are the full text, or null to delete a starter file. To add packages or modules, send the whole package.json and nuxt.config.ts; they install when the link opens.
- nuxt: 5 for the Nuxt 5 nightly starter; Nuxt 4 when left out.
- repo and ref: start from a directory of a public repository by its web URL; files are then what differs from it.
- open: files the editor opens as tabs, the first shown; put the key file first.
- preview: the route path the preview opens on, such as "/about".`,
  inputSchema,
  label: {
    start: ({ title }) => title ? `Creating playground “${title}”` : 'Creating Nuxt playground'
  },
  async execute({ title, files, nuxt, repo, ref, open, preview }) {
    const shareBody = {
      ...(files !== undefined ? { files } : repo ? {} : { files: {} }),
      ...(nuxt !== undefined ? { nuxt } : {}),
      ...(repo !== undefined ? { repo } : {}),
      ...(ref !== undefined ? { ref } : {}),
      ...(open !== undefined ? { open } : {}),
      ...(preview !== undefined ? { preview } : {})
    }

    let response: Response
    try {
      response = await fetch(PLAY_SHARE_API, {
        method: 'POST',
        headers: { 'content-type': 'application/json' },
        body: JSON.stringify(shareBody),
        signal: AbortSignal.timeout(15_000)
      })
    } catch (error) {
      const message = error instanceof Error ? error.message : String(error)
      return { error: `play.nuxt.com could not create the link: ${message}` }
    }

    const data = await response.json().catch(() => null) as { url?: unknown, message?: unknown } | null
    if (!response.ok || !isPlayNuxtUrl(data?.url)) {
      const message = typeof data?.message === 'string' && data.message
        ? data.message
        : `play.nuxt.com could not create the link (${response.status})`
      return { error: message }
    }

    const file = open?.[0]
      ?? (files
        ? Object.entries(files)
          .filter(([, content]) => typeof content === 'string')
          .map(([path]) => path)
          .sort()[0]
        : undefined)

    return {
      url: data.url,
      title: title?.trim() || undefined,
      repo,
      file,
      nuxt,
      preview
    }
  }
})
