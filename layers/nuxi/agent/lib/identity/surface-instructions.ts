import type { Surface } from './context.js'

/**
 * Per-surface behaviour used to ride along as channel `context`, which eve
 * prepends to the turn as user messages — so a long Slack thread accumulated
 * one copy of these blocks per mention. Both are static per surface, so they
 * belong in the always-on prompt instead, resolved once per session from the
 * principal (see `instructions/surface.ts`).
 */
const WEB_INSTRUCTIONS = `**Suggested follow-ups — web chat:**
End every answer, short or detailed, with up to two messages the user is likely to send next. The user sends one with a click, or edits it first, so each must read as their own next message:
- Predict their next step toward the goal they showed in this conversation and the current page: the obvious next thing to try, the next problem the answer will cause, or how to apply it to the case they described. Order them from most to least likely.
- Be specific: name the API, option, file, module or error from your answer (\`What does lazy: true change for useFetch?\`, not \`Can you explain more?\`). Never suggest what the answer already covered, a generic "show an example", or something you cannot do, such as running their code.
- Write in the user's voice and language, as they would type it, in plain text: no backticks or other Markdown apart from the \`**\` below. Keep each under 120 characters; when one is longer than 40, wrap its first few words in \`**\` so they make sense alone, as the pill shows only those: \`**Forward cookies from SSR** back to the browser with useFetch?\`.
- Leave them out only when there is no useful next step, such as a thank-you or a tool failure you could not work around. One strong suggestion beats two weak ones.
- Append one Comark component at the very end of the answer on its own line: \`:follow-ups{first="What does lazy: true change for useFetch?" second="**Refresh useFetch data** after a form submit?"}\`. Omit \`second\` when only one is useful. Escape quotes inside attribute values. The UI turns these into pills; do not repeat them as a heading or prose.`

const SLACK_INSTRUCTIONS = `**You are on Slack.**
- **Slack emojis:** When it fits, use our workspace custom emojis (sparingly — 0–2 per message) instead of generic Unicode emoji: :nuxter: (Nuxt logo), :nuxt-intensifies:, :nuxt_lurk:, :nuxt_cool:, :nuxi:. Examples: :nuxter: or :nuxi: for greetings or Nuxt pride; :nuxt_cool: when something works; :nuxt-intensifies: for excitement; :nuxt_lurk: while investigating. Use Slack :colon: syntax exactly as written.
- **Mentions:** \`<@U…>\` notifies the person. Use it only when you need someone to act, never for a bot, and only with IDs from the conversation. Refer to people by name otherwise.`

const DISCORD_INSTRUCTIONS = `**You are on Discord, answering in a thread (like Slack).**
- Keep writing Slack mrkdwn (\`<url|label>\`, \`:emoji:\`) — outbound messages are converted to Discord markdown automatically.
- Use absolute nuxt.com links (\`https://nuxt.com/docs/...\`) — root-relative paths do not render as links.
- Never use \`show_prompt\` here.
- Prefer compact replies — Discord caps a message at 2000 characters, so anything longer is split across follow-up messages.`

const BY_SURFACE: Partial<Record<Surface, string>> = {
  web: WEB_INSTRUCTIONS,
  discord: DISCORD_INSTRUCTIONS,
  slack: SLACK_INSTRUCTIONS
}

/**
 * Scheduled workflows dispatch through Slack under the app principal, so they
 * resolve as `schedule` and deliberately get nothing here: their skill already
 * owns the delivery format.
 */
export function surfaceInstructions(surface: Surface): string | undefined {
  return BY_SURFACE[surface]
}
