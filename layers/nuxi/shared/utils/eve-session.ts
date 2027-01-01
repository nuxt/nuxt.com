/** Eve records who may open a session from this time on. */
const MEMBERS_RECORDED_SINCE = Date.UTC(2027, 0, 1, 17)

const CROCKFORD_BASE32 = '0123456789ABCDEFGHJKMNPQRSTVWXYZ'

/** Session ids are `wrun_` and a ULID. The ULID's first character also holds flags, so it is left out of the time. */
function sessionStartedAt(sessionId: string): number {
  const time = sessionId.match(/^wrun_[0-7]([0-9A-HJKMNP-TV-Z]{9})[0-9A-HJKMNP-TV-Z]{16}$/)?.[1]
  if (!time) return 0
  return [...time].reduce((total, char) => total * 32 + CROCKFORD_BASE32.indexOf(char), 0)
}

/** Whether Eve has no record of who may open a session. Ids with an unknown format count as unrecorded. */
export function isUnrecordedSession(sessionId: string): boolean {
  return sessionStartedAt(sessionId) < MEMBERS_RECORDED_SINCE
}

/** The session id in an Eve request URL, if it names one. */
export function requestedSessionId(url: string): string | undefined {
  const segments = new URL(url).pathname.split('/').filter(Boolean)
  const index = segments.indexOf('session')
  const segment = index === -1 ? undefined : segments[index + 1]
  return segment && decodeURIComponent(segment)
}
