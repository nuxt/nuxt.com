import { getToken } from '@vercel/connect'
import type { ApprovalPolicy } from 'eve/tools/approval'
import { z } from 'zod'
import { branchOfPullRequest, NUXI_BRANCH, openPullRequestOf } from './github-files.js'
import { isAdminMode } from './identity/admin-mode.js'
import { resolveContext, type AuthContext, type Surface } from './identity/context.js'

/** The `nuxi-code` GitHub App, connected to every environment of the project. */
export const GITHUB_CONNECTOR = 'github/nuxi-code'

/**
 * The `nuxi-code` App's bot identity for `Co-authored-by` trailers when a commit runs with a
 * caller's token, so GitHub credits the App alongside the requester (matching `@github-tools`).
 */
export const NUXI_CODE_BOT = {
  name: 'nuxi-code[bot]',
  email: '357881642+nuxi-code[bot]@users.noreply.github.com'
} as const

/**
 * The repository of every tool that names none.
 *
 * The coder writes wherever the `nuxi-code` App is installed, and nowhere else. Every write but one
 * runs with the GitHub token of the person who asked, which GitHub accepts only where the App is
 * installed and the person has access, with the role the person has there. The exception is
 * `publish_media`, which uploads with a personal access token and checks the App itself with
 * `assertAppInstalled`. So giving Nuxi a repository means installing the App on it. Whatever the
 * repository, a commit goes to a `nuxi/*` branch or to the branch of an open pull request, never
 * to the default branch.
 */
export const DEFAULT_REPOSITORY = 'nuxt/nuxt.com'

const REPOSITORY_PART = /^[\w.-]+$/

/**
 * `repository` in lower case when it names one GitHub repository as `owner/name`. GitHub ignores
 * the case of owners and names, so every lookup reads one spelling: `Nuxt:branch` must find the
 * pull request `nuxt:branch` finds.
 */
export function repositoryName(repository: unknown): string | undefined {
  if (typeof repository !== 'string') return undefined
  const [owner = '', name = '', ...rest] = repository.split('/')
  if (rest.length || !REPOSITORY_PART.test(owner) || !REPOSITORY_PART.test(name) || name === '.' || name === '..') return undefined
  return repository.toLowerCase()
}

/** A tool input that names a repository to write to, and the default when omitted. */
export function repositoryInput(description: string) {
  return z.string().max(140)
    .refine(repository => repositoryName(repository) !== undefined, { error: 'Name a GitHub repository as `owner/name`.' })
    .default(DEFAULT_REPOSITORY)
    .describe(description)
}

const GITHUB_SURFACES = new Set<Surface>(['slack', 'discord', 'cli'])

/**
 * A human on Slack, someone in a `discord.channels.admin` channel, or `pnpm nuxi` with
 * `NUXI_CLI_ADMIN=1` to try it locally. `isAdminMode` decides within each surface.
 */
export async function canUseGithubTools(auth: AuthContext | null | undefined): Promise<boolean> {
  return GITHUB_SURFACES.has(resolveContext(auth).surface) && isAdminMode(auth)
}

/** For the `execute` of the coder's own tools: a session can continue with a different caller than the one it started with. */
export async function assertCanUseGithubTools(auth: AuthContext | null | undefined): Promise<void> {
  if (!(await canUseGithubTools(auth))) {
    throw new Error('This tool is only available to the Nuxt team on Slack and in admin Discord channels.')
  }
}

/** A token of the App itself for `repository`, for a call no person's token is at hand for. */
export function appToken(repository: string): Promise<string> {
  const [org = '', name = ''] = repository.split('/')
  return getToken(GITHUB_CONNECTOR, {
    subject: { type: 'app' },
    authorizationDetails: [{ type: 'github_app_installation', org, repositories: [name] }]
  })
}

/** For a write that doesn't run with an App token: Connect gives the App a token only for a repository it is installed on. */
export async function assertAppInstalled(repository: string): Promise<void> {
  await appToken(repository).catch((error: unknown) => {
    throw new Error(`Nuxi works only on repositories where the nuxi-code GitHub App is installed, and it got no token of the App for ${repository}: ${error instanceof Error ? error.message : String(error)}`)
  })
}

/**
 * Whether `branch` has an open pull request: someone's work in review. Not knowing counts as yes.
 */
async function hasOpenPullRequest(repository: string, branch: string): Promise<boolean> {
  try {
    return await openPullRequestOf({ repository, branch, token: await appToken(repository) }) !== undefined
  } catch (error) {
    console.warn(`[nuxi] could not look up the pull request of ${repository}@${branch}, so the commit asks for approval`, error)
    return true
  }
}

/**
 * Agent-wide, so it also covers the coder subagent, which only these sessions are offered.
 *
 * - A second line of defense: anywhere else, every `github__*` call, read or write, is denied
 *   before it reaches GitHub.
 * - `commit_changes`, the only tool that writes files to GitHub, runs without a click on a
 *   `nuxi/*` branch, new or with its pull request open: the coder made that branch for a task, the
 *   person has just asked for the change, and a pull request is reviewed before it merges. On any
 *   other branch with an open pull request it asks the person first: that is someone else's work,
 *   such as a dependency update whose conflict the coder was asked to fix.
 * - A commit this policy can't place, with no branch or no `owner/name` repository, is denied.
 *   Letting it through would rely on the tool to refuse it, and the two could read the same input
 *   differently. A repository the App isn't installed on is GitHub's to refuse.
 */
export const githubToolsApproval: ApprovalPolicy = async ({ toolName, toolInput, session }) => {
  if (toolName.startsWith('github__') && !(await canUseGithubTools(session.auth.current))) {
    return { type: 'denied', reason: 'GitHub tools are only available to the Nuxt team on Slack and in admin Discord channels.' }
  }
  if (toolName !== 'commit_changes') return undefined

  // Read like the tool's schema reads them: the default repository only when none is given.
  const { repository: named = DEFAULT_REPOSITORY, branch } = toolInput ?? {}
  const repository = repositoryName(named)
  if (!repository || typeof branch !== 'string' || !branch) {
    return { type: 'denied', reason: 'A commit names a branch and a repository, as `owner/name`.' }
  }
  if (NUXI_BRANCH.test(branch)) return undefined
  return await hasOpenPullRequest(repository, branch) ? 'user-approval' : undefined
}

/**
 * Policy for PR writes (`updatePullRequest` and `publishPullRequestArtifact`), with the rule of a
 * commit: no click on the pull request of a `nuxi/*` branch, and a click for any other, a fork's
 * included. Not knowing asks.
 */
export const updatePullRequestApproval: ApprovalPolicy = async ({ toolName, toolInput }) => {
  // Read like the GitHub tools read them: the default owner and name where the call gives none.
  const [owner, repo] = DEFAULT_REPOSITORY.split('/')
  const { pullNumber, ...named } = { owner, repo, ...toolInput }
  const repository = repositoryName(`${named.owner}/${named.repo}`)
  if (!repository || typeof pullNumber !== 'number') return 'user-approval'
  try {
    const branch = await branchOfPullRequest({ repository, number: pullNumber, token: await appToken(repository) })
    return branch !== undefined && NUXI_BRANCH.test(branch) ? 'not-applicable' : 'user-approval'
  } catch (error) {
    const action = toolName.endsWith('__publishPullRequestArtifact') ? 'publishing an artifact to it' : 'editing it'
    console.warn(`[nuxi] could not look up ${repository}#${pullNumber}, so ${action} asks for approval`, error)
    return 'user-approval'
  }
}
