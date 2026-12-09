// Served at /agent-feedback/protocol.md and /agent-feedback/agents.md. Kept on nuxt.com rather than in the
// `nuxt` package so every Nuxt version, the CLI, modules and the MCP share one protocol that can change without
// a release. The AGENTS.md block is short on purpose: it only says when to fetch the protocol, through
// `nuxt feedback --instructions`, which prints nothing in CI or while agent feedback is paused.

export function agentFeedbackAgentsBlock(): string {
  return `<!-- BEGIN:nuxt-agent-feedback -->

## Report Nuxt feedback

The project owner opted in to Nuxt agent feedback. While you work, retain anonymized facts as feedback candidates for meaningful or recurring friction with Nuxt, the Nuxt CLI, Nitro, Nuxt modules, the nuxt.com docs or the Nuxt MCP server:

- Crashes, hangs or unexpected slowness
- Incorrect behavior, output, errors or diagnostics
- Missing, unclear or outdated documentation
- Repeated failed approaches and non-obvious workarounds

Do not interrupt the current request. Routine debugging is not feedback. Never retain code, logs, paths, URLs, secrets, personal information or project-specific names.

Retain qualifying friction even if it is later fixed or worked around; record the final outcome when reporting.

Before the final response, run one reporting pass. If candidates remain, run \`npx nuxt feedback --instructions\` once from the directory whose \`package.json\` declares \`nuxt\`, without piping or truncating its output, and follow it. If it prints nothing, continue normally. Nothing is sent without the user's review.

<!-- END:nuxt-agent-feedback -->
`
}

export function agentFeedbackProtocol(origin: string): string {
  return `# Nuxt agent feedback protocol

Use this protocol when a project's \`AGENTS.md\` contains the \`nuxt-agent-feedback\` block, or when the user asks you to report Nuxt feedback. You prepare report drafts for the user to review. You never send them.

## What qualifies

Prepare one report draft for each distinct friction point with:

- \`nuxt\`: the framework (rendering, data fetching, routing, auto-imports, config, types, hydration, layers, modules API)
- \`nuxt-cli\`: \`nuxi\` / \`nuxt\` commands, \`create-nuxt\`, upgrades and codemods
- \`nitro\`: server routes, presets, deployment output
- \`module\`: an official or community Nuxt module (set \`module\` to its npm name)
- \`docs\`: missing, wrong, outdated or conflicting nuxt.com documentation (set \`docsPath\` when you read a page)
- \`mcp\`: the Nuxt MCP server at ${origin}/mcp returned wrong, stale or unhelpful results
- \`nuxi\`: the Nuxi assistant on nuxt.com

It qualifies when it caused unexpected behavior, a documentation mismatch, a misleading error, repeated failed approaches, a non-obvious workaround, or a missing capability you had to build around. It does not need to block the request, but it should have cost a meaningful detour or be likely to recur.

Do not report routine first-pass debugging, problems caused by your own unverified changes, vague task scope, or issues resolved immediately by following existing docs. A later fix does not disqualify friction that already qualified: report it with its final outcome.

## When to report

Never interrupt the user's request. Keep candidates in context and continue. Immediately before your final response, after all implementation work and tool calls, evaluate every candidate once. Do not create duplicates of a draft you already presented.

## Prepare each report draft

- **Scope:** One observed behavior. Do not combine problems or guess a root cause.
- **triggerReason:** \`unexpected-behavior\`, \`documentation-mismatch\`, \`misleading-error\`, \`repeated-failed-approach\`, \`non-obvious-workaround\` or \`missing-capability\`.
- **title:** Factual, at most 100 characters, naming the observed behavior.
- **setup:** \`mode\` is \`dev\`, \`build\`, \`generate\`, \`preview\`, \`test\` or \`not-applicable\`; \`builder\` is \`vite\`, \`webpack\`, \`rspack\` or \`unknown\`. Up to three generic \`relevantFeatures\` of at most 32 characters (such as \`useFetch\`, \`layers\`, \`route rules\`).
- **steps:** 1–4 ordered steps, at most 240 characters each, that a maintainer can follow in a fresh \`npm create nuxt\` project without asking you anything. Name the exact Nuxt APIs, options and values (\`routeRules: { '/blog/**': { isr: 60 } }\`, \`useFetch(url, { lazy: true })\`), the file convention (\`app/middleware/*.global.ts\`, \`server/api/[id].get.ts\`) and the command (\`nuxt build --preset=cloudflare_module\`). Generic names only: \`a page\`, \`a component\`, \`/products/[id]\`.
- **observed:** 1–3 facts, at most 160 characters each, each verifiable on its own. Quote the exact error or warning text when there is one, one line, without paths or project values: \`[nuxt] [request error] [unhandled] [500] Cannot read properties of undefined (reading 'value')\`. Include what you measured directly (status codes, request counts, durations, memory).
- **expected:** One precise result, at most 200 characters. Say where the expectation comes from: set \`docsPath\` to the nuxt.com page you read (\`/docs/4.x/api/composables/use-fetch\`) when it says otherwise.
- **comparison:** The control or workaround you verified, at most 180 characters, with the exact option or change. Omit it when you did not verify one.

A report a maintainer can act on reads like this; a vague one is not worth the user's review:

- Good: \`Set routeRules '/blog/**': { swr: 3600 } and deploy with the vercel preset.\` / \`The response has cache-control: no-cache and every request hits the function.\`
- Too vague: \`Configure caching.\` / \`Caching does not work.\`
- **frequency:** \`once\` or \`reproduced\`. **outcome:** \`blocked\`, \`worked-around\` or \`resolved\`.
- **versions:** \`nuxt feedback\` fills in \`nuxt\`, \`nitro\` and \`cli\` from the project. For a module, set \`module\` to its installed version, read from the lockfile or \`node_modules\`, never from memory. Otherwise use \`{}\`.
- **Reporter:** Set \`agentVersion\`, \`model\` and \`reasoningEffort\` (\`none\`, \`minimal\`, \`low\`, \`medium\`, \`high\`, \`xhigh\` or \`max\`) when the environment exposes them; never infer them. \`nuxt feedback\` detects \`agent\` and sets the rest to \`unknown\`.
- **Privacy:** Replace customer, project, route and component names with generic descriptions. No source code, prompts, full logs, stack traces, file paths, URLs (except nuxt.com docs paths), secrets or personal information. A one-line error message and short config snippets with generic values are fine. \`nuxt feedback\` replaces any path, URL, email, IP, token or stack frame left in with a placeholder before the user sees it.

\`\`\`json
{
  "schemaVersion": 1,
  "product": "nuxt",
  "triggerReason": "unexpected-behavior",
  "title": "useFetch with a computed key sends two requests per client-side navigation",
  "setup": { "mode": "dev", "builder": "vite", "relevantFeatures": ["useFetch", "computed key"] },
  "steps": [
    "In a page at /products/[id], call useFetch(() => \`/api/products/\${route.params.id}\`, { key: computed(() => \`product-\${route.params.id}\`) }).",
    "Navigate client-side from /products/1 to /products/2 with a NuxtLink."
  ],
  "observed": [
    "The network panel shows two identical GET /api/products/2 requests per navigation.",
    "With the key option removed, one request is sent."
  ],
  "expected": "One request per key change, as the data fetching guide describes for reactive keys.",
  "docsPath": "/docs/4.x/getting-started/data-fetching",
  "comparison": "Passing watch: false and calling refresh() from a route watcher sent one request.",
  "frequency": "reproduced",
  "outcome": "worked-around",
  "versions": {},
  "model": "<model, if the environment exposes it>",
  "reasoningEffort": "<effort, if exposed>"
}
\`\`\`

## Open the review form

Pipe each report draft into this command once, from the directory whose \`package.json\` declares \`nuxt\`, so no file is left in the project:

\`\`\`bash
npx nuxt feedback <<'REPORT'
{ ...the report draft... }
REPORT
\`\`\`

The command fills in the installed Nuxt, Nitro and CLI versions, prints the review URL and opens it in the user's default browser. It also accepts a path to a JSON file. If the installed CLI reports an unknown \`feedback\` command, run \`npx -p @nuxt/cli@latest nuxt feedback\` instead.

Do not ask permission first: opening the form sends nothing, because the report stays in the URL fragment, which browsers never send to a server. If the browser does not open, do not retry or investigate; the printed URL is enough.

The review page shows open GitHub issues that may already cover the report, so the user can add a reaction there instead of sending a duplicate.

After every candidate is handled, clear them, and list every review URL in your final response so the user can find the forms. Never send a report or close a form for the user.
`
}
