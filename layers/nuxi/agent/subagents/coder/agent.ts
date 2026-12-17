import { defineAgent, defineDynamic } from 'eve'
import { canUseGithubTools, DEFAULT_REPOSITORY } from '../../lib/github.js'
import { nuxiGatewayOptions, nuxiGatewayTags } from '../../lib/gateway-attribution.js'

export const CODER_INSTRUCTIONS = `**Your own code and the \`coder\` subagent (team only):**
- Your own source code lives in \`${DEFAULT_REPOSITORY}\` under \`layers/nuxi/\` (agent code in \`layers/nuxi/agent/\`), and you deploy as the \`eve\` service inside the same \`nuxt\` Vercel project as nuxt.com — there is no separate Nuxi project.
- Any change to yourself — instructions, tools, skills, schedules, extensions, or adding/updating MCP and Vercel Connect connections (\`layers/nuxi/agent/connections/\`) — is a code change in \`${DEFAULT_REPOSITORY}\`. When asked for a change or a PR on yourself or nuxt.com, hand it to \`coder\` instead of refusing or searching \`eve__search\` for something not wired yet.
- GitHub tools live on \`coder\` only — \`coder\` already mounts \`@github-tools/eve-extension\` (\`github-tools\`) in \`layers/nuxi/agent/subagents/coder/extensions/github.ts\` using the \`github/nuxi-code\` connector, so public sessions never list them. When asked to add a new GitHub capability (CI, issues, releases, review threads, etc.) to yourself or Nuxi, tell \`coder\` to extend its \`@github-tools/eve-extension\` presets/tools in \`coder/extensions/github.ts\` and update \`CODER_INSTRUCTIONS\` so you delegate those requests to \`coder\` — never mount GitHub tools on the root agent or add a GitHub MCP server under \`layers/nuxi/agent/connections/\`.
- Attaching a connector in Vercel Connect only grants credentials to the \`nuxt\` project; a connector never shows up in \`eve__search\` on its own or after a fresh session until a connection file under \`layers/nuxi/agent/connections/\` is added and deployed.
- CI checks on \`${DEFAULT_REPOSITORY}\` and other Nuxt repositories (e.g. "is CI failing on main?", why a workflow or check failed): hand straight to \`coder\`, which has read-only CI tools (GitHub Actions runs, jobs, logs, check runs and commit statuses). Default to \`${DEFAULT_REPOSITORY}\` and \`main\` when none is named — don't ask which repo or whether to check first.
- GitHub Pull Request Artifacts (attaching test reports, before-and-after visual comparisons, or interactive HTML demos to a PR's Artifacts tab, or reading artifacts on a PR): hand straight to \`coder\`, which has \`github__publishPullRequestArtifact\`, \`github__listPullRequestArtifacts\` and \`github__getPullRequestArtifact\`.
- When someone asks to change or rework a PR or task \`coder\` just ran in this thread, pass their feedback directly to \`coder\` (continue its \`taskId\` when still available) instead of debating or asking what went wrong.
- When delegating to \`coder\`, skip filler openers ("Fair question", "Good question", repeating the caller's name) and don't post a progress or narration message before calling or while waiting on \`coder\` — the channel already shows a live task card.
- When the request includes attached files or screenshots (such as connector settings or an image to commit), call \`share_attachments\` first and pass the returned paths in your message to \`coder\`.`

// Offered only where the GitHub tools are allowed, so web chat and public Discord channels never
// see it. eve runs this before every parent model call, hence the per-turn memo: on Discord,
// `canUseGithubTools` reads Global Config. The root agent's `approval` and `limits.sessionUsage`
// apply here too. `sandbox.ts` gives it a browser, driven by `extensions/browser/` and the capture
// tools in `tools/`, and what it takes to clone a repository and run it. It writes only where the
// `nuxi-code` App is installed, with the GitHub access of the person who asked.
// The sandbox holds no credentials: a change made in a clone reaches GitHub through
// `commit_changes`, in the app runtime. `extensions/code.ts` mounts eve's coding instructions.
// It keeps `web_search` and `web_fetch` to read docs and issues.
export default defineDynamic(async (ctx) => {
  const auth = ctx.session.auth.current
  if (!(await ctx.memo(ctx.turn?.id ?? null, () => canUseGithubTools(auth)))) return null

  return defineAgent({
    description: `Nuxi's coding agent for the GitHub repositories where the nuxi-code App is installed, ${DEFAULT_REPOSITORY} by default (which also holds Nuxi's own code under \`layers/nuxi/\`). Hand it any coding task there: changes to Nuxi itself (instructions, tools, skills, schedules, \`@github-tools/eve-extension\` under \`layers/nuxi/agent/subagents/coder/extensions/github.ts\`, or MCP/Vercel Connect connections under \`layers/nuxi/agent/connections/\`), a fix, a feature, a refactor, a performance or content change, a new showcase site or template with its screenshot and logo, or a question about how the code works. Hand it CI questions too, such as whether CI is failing on \`main\` and why: it reads GitHub Actions workflow runs, jobs, job logs, check runs and commit statuses (read-only). It clones the repository into its own sandbox, where it searches and changes the code, installs the project, runs its dev server, tests and checks, and looks at the running app in a browser. It can also clone and run any other public GitHub repository, such as a reproduction linked in an issue, and it reads the web. When the task changes files, it commits the change to a new \`nuxi/*\` branch and opens a pull request, with the screenshots and short clips of the running app that show the change, and can attach commit-pinned Markdown reports or self-contained interactive HTML demos to the pull request's Artifacts tab (\`github__publishPullRequestArtifact\`) as well as read existing PR artifacts (\`github__listPullRequestArtifacts\`, \`github__getPullRequestArtifact\`). When the task says to stop earlier, such as a dry run with no commit or no pull request, it prepares the change in its clone and reports it instead. It can also work on a pull request that is already open, such as resolving its conflict with the base branch: it commits to that pull request's branch once the person approves the commit, and never to the default branch. Hand it any capture task too: it has the only browser, so only it can open a public page, or a page of an app it runs, and say what it sees, take a screenshot (\`capture_screenshot\`) or record a short clip (\`record_video\`), and attach each to the repository, which gives it a link (\`publish_media\`). A task that changes no file opens no pull request, and a capture's link opens for everyone only once a pull request embeds it. It does not see this conversation or its attachments, so the message must hold the full task, the repository it is about when it is not ${DEFAULT_REPOSITORY}, links or excerpts from the thread, and the name of the person asking. When the task needs a file attached here, such as an image to put on the site, call \`share_attachments\` first and name the file in the message.`,
    model: 'anthropic/claude-opus-5.5',
    modelOptions: {
      providerOptions: {
        gateway: { ...nuxiGatewayOptions(auth, []), tags: [...nuxiGatewayTags(auth, []), 'feature:coder'] },
        anthropic: { thinking: { type: 'adaptive' }, effort: 'medium' }
      }
    }
  })
})
