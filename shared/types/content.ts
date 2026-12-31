/** A pull request preview, as its banner shows it (`GET /api/pull/:repo/:number`). */
export interface PullPreviewSummary {
  /** `nuxt/nuxt` */
  repo: string
  number: number
  title: string
  url: string
  /** The head commit the instance the PR replaces is pinned to. */
  sha: string
  /** Pages the PR adds, changes or removes, in GitHub's file order. */
  pages: Array<{ title: string, path: string, removed: boolean }>
}
