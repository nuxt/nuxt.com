import type { ModelMessage } from 'ai'
import { defineAgent, defineDynamic } from 'eve'
import { resolveContext, type AuthContext } from './lib/identity/context.js'
import { nuxiGatewayOptions } from './lib/gateway-attribution.js'
import { githubToolsApproval } from './lib/github.js'

const MODEL = 'anthropic/claude-haiku-5.5'
// Slack is the internal team workspace (low volume, high-stakes coder delegation and debugging),
// where Haiku at low effort misreads follow-up feedback and over-explains.
const SLACK_MODEL = 'google/gemini-4-neon'

/**
 * Low effort keeps chat replies fast; schedules have no one waiting on them and
 * chain many tool calls into a digest, so they keep the extra reasoning.
 */
function anthropicOptions(surface: ReturnType<typeof resolveContext>['surface']) {
  return {
    thinking: {
      type: 'adaptive'
    },
    effort: surface === 'schedule' ? 'medium' : 'low'
  }
}

/**
 * Public surfaces stay on Haiku for speed and cost; Slack uses Gemini 4 Neon for
 * team conversations and coder orchestration (Gemini ignores the `anthropic`
 * provider key, which stays in place for the Sonnet fallback). The gateway
 * options carry the `surface:*` / `feature:*` tags a digest needs to break spend
 * down per channel.
 * Memoized per turn: eve runs the resolver before every model call, and the
 * tags only need the turn's prompt in history (that is where a schedule's skill
 * id becomes visible), so the selection stays fixed through the turn's tool calls.
 */
function selectModel(auth: AuthContext | null | undefined, messages: readonly ModelMessage[]) {
  const surface = resolveContext(auth).surface
  return {
    model: surface === 'slack' ? SLACK_MODEL : MODEL,
    modelOptions: {
      providerOptions: {
        gateway: nuxiGatewayOptions(auth, messages),
        anthropic: anthropicOptions(surface)
      }
    }
  }
}

export default defineAgent({
  // No fallback: since eve 0.38 a dynamic model has no compiled default and
  // sibling `modelOptions` are forbidden — a resolver failure fails the turn,
  // and every selection carries its own options through `selectModel`.
  model: defineDynamic(ctx => ctx.memo(ctx.turn?.id ?? null, async () =>
    selectModel(ctx.session.auth.current, await ctx.messages())
  )),
  // Runs next to every tool's own policy, and eve keeps the stricter result.
  approval: githubToolsApproval,
  // Cap per-window spend directly via AI Gateway's rolled-up `costUsd` (which
  // prices cache reads, cache writes, output, and model differences accurately),
  // with a 10M non-cached input token fallback if `costUsd` is ever absent.
  // Sized to stay out of the way of normal multi-turn `coder` PR sessions
  // (~$1.50–$3.50) and unattended schedules (~$0.50, which fail instead of
  // prompting when a limit trips), while still catching runaway loops.
  limits: {
    sessionUsage: ({ window }) =>
      (window.costUsd ?? 0) >= 10
      || window.inputTokens - window.cacheReadTokens >= 10_000_000
  },
  // Keep Discord (and its optional native zlib) out of the Rolldown graph —
  // discord.js uses direct `eval` and `@discordjs/ws` optionally imports
  // `zlib-sync`, both of which spam `eve dev` compile diagnostics.
  build: {
    externalDependencies: [
      '@chat-adapter/discord',
      'discord.js',
      '@discordjs/ws',
      'zlib-sync'
    ]
  }
})
