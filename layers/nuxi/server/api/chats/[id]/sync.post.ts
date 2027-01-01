import type { ExtractTablesWithRelations } from 'drizzle-orm'
import type { LibSQLTransaction } from 'drizzle-orm/libsql'
import { and, eq } from 'drizzle-orm'
import { z } from 'zod'
import { createError, defineHandler, readValidatedBody } from 'nuxt/server'
import { isUnrecordedSession } from '../../../../shared/utils/eve-session'

type Tx = LibSQLTransaction<typeof schema, ExtractTablesWithRelations<typeof schema>>

/**
 * End-of-turn sync: upserts the turn's assistant messages and stores the
 * session stream cursor. User messages are persisted at send time, so DB
 * history is append-only — nothing is ever deleted or reordered.
 */
export default defineHandler(async (event) => {
  const { user } = await requireUserSession(event)

  const { id } = await getValidatedParams(event, z.object({
    id: z.uuid()
  }))

  const body = await readValidatedBody(event, z.object({
    messages: z.array(z.object({
      id: z.string().min(1),
      role: z.literal('assistant'),
      parts: uiMessagePartsSchema,
      metadata: z.record(z.string(), z.unknown()).optional()
    })).default([]),
    session: z.object({
      sessionId: z.string().min(1),
      streamIndex: z.number().int().nonnegative()
    }).optional()
  }).parse)

  const chat = await db.query.chats.findFirst({
    where: () => and(
      eq(schema.chats.id, id),
      eq(schema.chats.userId, user.id)
    )
  })

  if (!chat) {
    throw createError({ status: 404, statusText: 'Chat not found' })
  }

  // The saved session id proves who owns an unrecorded session, so a request can't introduce one.
  const session = body.session && (body.session.sessionId === chat.state?.sessionId || !isUnrecordedSession(body.session.sessionId))
    ? body.session
    : undefined

  const now = Date.now()

  await db.transaction(async (tx: Tx) => {
    for (const [index, message] of body.messages.entries()) {
      await tx.insert(schema.messages).values({
        id: message.id,
        chatId: id,
        role: 'assistant',
        parts: message.parts,
        metadata: message.metadata ?? null,
        // Spread batch rows by one second: createdAt drives read order and is
        // stored with second precision. Conflicts keep their original value.
        createdAt: new Date(now + index * 1000)
      }).onConflictDoUpdate({
        target: [schema.messages.chatId, schema.messages.id],
        set: {
          parts: message.parts,
          metadata: message.metadata ?? null
        }
      })
    }

    await tx.update(schema.chats).set({
      updatedAt: new Date(),
      ...(session ? { state: session } : {})
    }).where(eq(schema.chats.id, id))
  })

  return { ok: true }
})
