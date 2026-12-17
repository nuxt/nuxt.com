export interface GitHubTeamMember {
  name: string
  login: string
  avatarUrl: string
  pronouns?: string
  location?: string
  websiteUrl?: string
  sponsorsListing?: string
  score?: number
  socialAccounts: Record<string, {
    displayName: string
    url: string
  }>
}

/** The subset of GitHub's push payload the revalidation webhook reads. */
export interface GitHubPushCommit {
  added?: string[]
  modified?: string[]
  removed?: string[]
}

export interface GitHubPushPayload {
  ref?: string
  before?: string
  after?: string
  repository?: { full_name?: string }
  commits?: GitHubPushCommit[]
}

/** The subset of GitHub's release webhook payload used to emit `nuxt.release.published`. */
export interface GitHubReleaseWebhookPayload {
  action?: string
  repository?: { full_name?: string }
  release?: {
    tag_name?: string
    name?: string | null
    body?: string | null
    draft?: boolean
    prerelease?: boolean
    published_at?: string | null
    html_url?: string
  }
}
