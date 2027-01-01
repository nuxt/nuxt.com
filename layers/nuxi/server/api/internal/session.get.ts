import { and, eq, sql } from 'drizzle-orm'
import { z } from 'zod'
import { createError, defineHandler, getValidatedQuery } from 'nuxt/server'

/** Who is calling and, when `sessionId` is set, whether that Eve session belongs to one of their saved chats. */
export default defineHandler(async (event) => {
  requireInternalRequest(event)

  const { sessionId } = await getValidatedQuery(event, z.object({
    sessionId: z.string().min(1).optional()
  }).parse)

  const session = await getUserSession(event)
  const user = session.user

  if (user) {
    const ownedChat = sessionId && await db.query.chats.findFirst({
      columns: { id: true },
      where: () => and(
        eq(schema.chats.userId, user.id),
        eq(sql`json_extract(${schema.chats.state}, '$.sessionId')`, sessionId)
      )
    })

    return {
      principalId: user.id,
      principalType: 'user' as const,
      authenticated: true,
      ownsSession: Boolean(ownedChat),
      attributes: {
        login: user.username,
        name: user.name,
        avatar: user.avatar,
        role: user.role
      }
    }
  }

  const principalId = await getRateLimitPrincipalId(event)
  if (!principalId) {
    throw createError({
      status: 401,
      statusText: 'Anonymous session not initialized'
    })
  }

  return {
    principalId,
    principalType: 'anonymous' as const,
    authenticated: false,
    ownsSession: false
  }
})
