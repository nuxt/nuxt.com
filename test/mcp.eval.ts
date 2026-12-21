import { toAiSdkTools } from '@nuxtjs/mcp-toolkit/testing'
import { generateText, isStepCount } from 'ai'
import { describe, expect, it } from 'vitest'
import { NUXI_GATEWAY_TAG } from '../layers/nuxi/shared/utils/ai-gateway'

/**
 * MCP Evaluation Tests
 *
 * Topic questions go through `search-documentation`; the migration case still needs the
 * `migration-help` prompt, which AI SDK toolsets can't call as a tool yet.
 */
const model = 'anthropic/claude-haiku-4.5'
const MCP_URL = process.env.MCP_URL ?? 'http://localhost:3000/mcp'

/**
 * Evals share the agent's AI Gateway key, so untagged runs land in team-wide
 * reports and inflate Nuxi's apparent spend. No `zeroDataRetention` here: the
 * eval model has no guaranteed ZDR provider and the harness would fail outright.
 */
const providerOptions = {
  gateway: {
    tags: [NUXI_GATEWAY_TAG, 'surface:eval']
  }
}

let cachedTools: ReturnType<typeof toAiSdkTools> | undefined
function getMcpTools() {
  if (!cachedTools) {
    const pending = toAiSdkTools({ fetch: request => fetch(request) }, { url: MCP_URL }).catch((error) => {
      if (cachedTools === pending) cachedTools = undefined
      throw error
    })
    cachedTools = pending
  }
  return cachedTools
}

async function runEvalTask(prompt: string, maxSteps?: number) {
  const result = await generateText({
    model,
    prompt,
    providerOptions,
    tools: await getMcpTools(),
    ...(maxSteps ? { stopWhen: isStepCount(maxSteps) } : {})
  })
  // `result.toolCalls` only holds the last step, so multi-step cases would always come back empty
  return result.steps.flatMap(step => step.toolCalls.map(({ toolName, input }) => ({ toolName, input })))
}

interface ExpectedCall {
  toolName: string
  input?: Record<string, unknown>
}

interface EvalCase {
  input: string
  /** An array entry accepts any one of its calls */
  expected: (ExpectedCall | ExpectedCall[])[]
}

function matchCall({ toolName, input }: ExpectedCall) {
  return expect.objectContaining({ toolName, ...(input ? { input: expect.objectContaining(input) } : {}) })
}

/**
 * Every expected call must show up, in any order, and the model may make extra
 * calls on top. An expected `input` only has to be a subset of what it sent.
 */
function defineEval(name: string, cases: EvalCase[], maxSteps?: number) {
  describe(name, () => {
    it.each(cases)('$input', async ({ input, expected }) => {
      expect(await runEvalTask(input, maxSteps)).toEqual(expect.arrayContaining(
        expected.map(call => Array.isArray(call) ? expect.toBeOneOf(call.map(matchCall)) : matchCall(call))
      ))
    })
  })
}

defineEval('Evaluate Nuxt MCP Documentation Tools', [
  {
    input: 'I keep getting hydration mismatch errors in my Nuxt app. Find the documentation that explains this.',
    expected: [{ toolName: 'search-documentation' }]
  },
  {
    input: 'What are the different rendering modes available in Nuxt 4 and which one should I use for SEO?',
    expected: [{ toolName: 'search-documentation' }]
  },
  // TODO: Uncomment when the migration_help prompt becomes usable as a tool
  // {
  //   input: 'How do I migrate my composables from Nuxt 3 to Nuxt 4?',
  //   expected: [{ toolName: 'migration_help', input: { fromVersion: '3.x', toVersion: '4.x' } }],
  // },
  {
    input: 'Show me the introduction page for Nuxt 4',
    expected: [{ toolName: 'get-getting-started-guide', input: { version: '4.x' } }]
  }
])

defineEval('Evaluate Nuxt MCP Blog Tools', [
  { input: 'What are the latest performance improvements announced for Nuxt?', expected: [{ toolName: 'list-blog-posts' }] },
  { input: 'Show me announcements about major version releases', expected: [{ toolName: 'list-blog-posts' }] },
  { input: 'Has there been any blog post about server components or islands architecture?', expected: [{ toolName: 'list-blog-posts' }] },
  { input: 'Get the blog post about Nuxt 4', expected: [{ toolName: 'get-blog-post', input: { path: expect.stringMatching(/^(\/blog\/)?v4(\.md)?\/?$/) } }] }
], 3)

defineEval('Evaluate Nuxt MCP Deploy Tools', [
  { input: 'I need a deployment platform that supports edge functions and has a generous free tier. What are my options?', expected: [{ toolName: 'list-deploy-providers' }] },
  { input: 'What deployment providers support Docker containerization?', expected: [{ toolName: 'list-deploy-providers' }] },
  { input: 'I want to self-host my Nuxt app with automatic SSL. Show me how to deploy to a VPS.', expected: [{ toolName: 'list-deploy-providers' }] }
  // TODO: Uncomment when deployment_guide prompt becomes usable as a tool
  // { input: 'How do I deploy to Vercel?', expected: [{ toolName: 'deployment_guide', input: { provider: 'Vercel' } }] },
])

defineEval('Evaluate Nuxt MCP Module Tools', [
  { input: 'I need to add authentication with social login providers to my app. Find me a suitable module.', expected: [{ toolName: 'list-modules' }] },
  { input: 'What modules are available for image optimization and lazy loading?', expected: [{ toolName: 'list-modules' }] },
  { input: 'Show me popular UI component libraries for Nuxt 4', expected: [{ toolName: 'list-modules' }] },
  { input: 'I want to add i18n support for multiple languages. What module should I use and does it support Nuxt 4?', expected: [[{ toolName: 'list-modules' }, { toolName: 'get-module', input: { slug: '@nuxtjs/i18n' } }]] },
  { input: 'Get details about @nuxt/ui module', expected: [{ toolName: 'get-module', input: { slug: '@nuxt/ui' } }] }
], 3)

defineEval('Evaluate Nuxt MCP Playground Tools', [
  { input: 'Make a shareable reproduction of a Nuxt app where useState(\'count\', () => 0) in app/app.vue shows a button that increments it.', expected: [{ toolName: 'create-reproduction' }] },
  { input: 'Give me a play.nuxt.com link of the hello-world example from https://github.com/nuxt/examples/tree/main/examples/hello-world on Nuxt 5', expected: [{ toolName: 'create-reproduction', input: { repo: 'https://github.com/nuxt/examples/tree/main/examples/hello-world', nuxt: 5 } }] }
], 3)

defineEval('Evaluate Nuxt MCP Cross-Tool Workflows', [
  { input: 'I want to build an e-commerce site with Nuxt 4. What modules do I need and where should I deploy it?', expected: [{ toolName: 'list-modules' }, { toolName: 'list-deploy-providers' }] },
  { input: 'Show me the latest features in Nuxt 4 and link to the relevant documentation', expected: [
    [{ toolName: 'list-blog-posts' }, { toolName: 'get-changelog' }],
    [{ toolName: 'get-getting-started-guide' }, { toolName: 'get-documentation-page' }, { toolName: 'search-documentation' }]
  ] }
], 5)
