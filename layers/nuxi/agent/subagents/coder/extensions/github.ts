import githubExtension from '@github-tools/eve-extension'
import { DEFAULT_REPOSITORY, GITHUB_CONNECTOR, updatePullRequestApproval } from '../../../lib/github.js'

const [owner, repo] = DEFAULT_REPOSITORY.split('/')

// Mounted under the coder subagent only, so the root agent and its public sessions never list
// these tools. `githubToolsApproval` in the root `agent.ts` still gates every call.
export default githubExtension({
  connector: GITHUB_CONNECTOR,
  preset: ['pr-author', 'ci-ops'],
  // `pr-author` already includes `listPullRequestArtifacts` and `publishPullRequestArtifact`;
  // add `getPullRequestArtifact` so the coder can also read existing PR artifacts during reviews.
  // `deletePullRequestArtifact` stays out of reach.
  include: ['getPullRequestArtifact'],
  // Reading a repository, its pull requests, its pull request artifacts and its CI (Actions
  // workflows, runs, jobs and logs, check runs and commit statuses), opening a pull request and
  // publishing pull request artifacts. Files reach GitHub through `commit_changes` only, from a
  // clone the coder could run: one way to commit, with one rule for the branch it goes to. CI
  // stays read-only. Review-thread tools can come later.
  exclude: [
    'createBranch', // `commit_changes` creates the branch it commits to
    'editFiles',
    'createOrUpdateFile',
    'deleteBranch',
    'getBranchRules',
    'getCollaboratorPermission', // calls run with the asker's own token, so GitHub enforces their role
    'updatePullRequestBranch',
    'listPullRequestReviewThreads',
    'replyToReviewComment',
    'resolveReviewThread',
    'getCommit',
    'compareCommits',
    'searchCode', // the coder searches its clone
    'triggerWorkflow', // CI is read-only
    'cancelWorkflowRun',
    'rerunWorkflowRun',
    'createCommitStatus'
  ],
  // Calls default to nuxt/nuxt.com. No repository guardrail: GitHub refuses a write where the App
  // isn't installed, since every call runs with a token issued through it.
  context: { owner, repo },
  // Each call runs as the person who asked, so the pull request is theirs on GitHub. Someone who
  // hasn't connected GitHub yet gets a sign-in prompt instead of the App. Only `pnpm nuxi` with
  // `NUXI_CLI_ADMIN=1`, which has no GitHub user, runs as the App, for local testing.
  // `attribution` (on by default) credits the App with a PR footer.
  actAs: 'caller',
  // Opening a pull request or publishing a PR artifact needs no click: neither changes code, and
  // a person reviews and merges the pull request on GitHub. Editing a pull request asks, unless
  // it comes from a `nuxi/*` branch.
  requireApproval: {
    createPullRequest: 'never',
    updatePullRequest: updatePullRequestApproval,
    publishPullRequestArtifact: 'never'
  }
})
