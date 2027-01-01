import { isAdminDiscordChannel } from '../discord/access.js'
import { resolveContext, type AuthContext, type Context, type Surface } from './context.js'

export type { AuthContext } from './context.js'

/**
 * Whether the caller holds an authenticated principal rather than an anonymous
 * or missing session. Anonymous callers never qualify for admin tools or MCP connections.
 */
export function isAuthenticatedPrincipal(auth: AuthContext | null | undefined): boolean {
  if (!auth) return false
  if (typeof auth.principalId !== 'string' || !auth.principalId.trim()) return false
  if (auth.principalType === 'anonymous' || auth.authenticator === 'anonymous' || auth.authenticator === 'eval') {
    return false
  }
  return auth.principalType === 'user'
    || (auth.principalId === 'eve:app' && auth.principalType === 'runtime')
    || (auth.authenticator === 'local-dev' && auth.principalType === 'local-dev')
}

/** Stable per-turn, per-principal memo key for `ctx.memo` admin checks. */
export function adminMemoKey(turnId: string | null | undefined, auth: AuthContext | null | undefined) {
  return [
    turnId ?? null,
    auth?.issuer ?? null,
    auth?.authenticator ?? null,
    auth?.principalType ?? null,
    auth?.principalId ?? null
  ] as const
}

/** One predicate per surface — add a new surface here, never a new branch in `isAdminMode`. */
const ADMIN_MODE_RULES: Record<Surface, (ctx: Context) => boolean | Promise<boolean>> = {
  schedule: ctx => ctx.raw.principalId === 'eve:app' && ctx.raw.principalType === 'runtime', // Eve scheduler (no human in the loop) — always trusted
  slack: ctx => ctx.raw.principalType === 'user' && ctx.person !== null && !ctx.person.isBot, // human team member only
  // Only from a channel in `discord.channels.admin`; `channel` comes from the verified
  // live thread, so a HITL resume can't forge one to bypass the tiering. `discord.channels.public`
  // channels still dispatch (see `discord/access.ts`) but get the public toolset only.
  discord: async ctx => ctx.raw.principalType === 'user' && Boolean(ctx.channel && await isAdminDiscordChannel(ctx.channel.id)),
  web: ctx => ctx.raw.principalType === 'user' && ctx.raw.attributes?.role === 'admin', // GitHub-derived site role
  cli: ctx => ctx.raw.authenticator === 'local-dev' && ctx.raw.principalType === 'local-dev' && process.env.NUXI_CLI_ADMIN === '1' && process.env.VERCEL_ENV !== 'production',
  unknown: () => false
}

/** Whether the current session is in admin mode (every tool and capability, vs. the public toolset). */
export async function isAdminMode(auth: AuthContext | null | undefined): Promise<boolean> {
  if (!isAuthenticatedPrincipal(auth)) return false
  const ctx = resolveContext(auth)
  return ADMIN_MODE_RULES[ctx.surface](ctx)
}

/** For admin tools' `execute`: a session can continue with a different caller than the one it started with. */
export async function assertAdminMode(auth: AuthContext | null | undefined): Promise<void> {
  if (!(await isAdminMode(auth))) {
    throw new Error('This tool is only available in admin mode')
  }
}
