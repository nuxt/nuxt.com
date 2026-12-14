import { useLogger } from 'evlog'
import type { ExtractTablesWithRelations } from 'drizzle-orm'
import type { LibSQLTransaction } from 'drizzle-orm/libsql'
import { asc, eq } from 'drizzle-orm'
import { z } from 'zod'
import { createError, defineHandler, readValidatedBody } from 'nuxt/server'

type Tx = LibSQLTransaction<typeof schema, ExtractTablesWithRelations<typeof schema>>

export default defineHandler(async (event) => {
  const { user } = await requireUserSession(event)

  const { id, message } = await readValidatedBody(event, z.object({
    id: z.uuid(),
    message: z.object({
      id: z.string(),
      role: z.literal('user'),
      parts: z.array(z.object({ type: z.string() }).loose())
    })
  }).parse)

  const log = useLogger(event)
  log.set({
    user: { id: user.id, authenticated: true },
    chat: { id }
  })

  await db.transaction(async (tx: Tx) => {
    const existing = await tx.query.chats.findFirst({
      where: () => eq(schema.chats.id, id)
    })

    if (existing) {
      if (existing.userId !== user.id) {
        throw createError({ status: 403, statusText: 'Forbidden' })
      }

      await tx.insert(schema.messages).values({
        id: message.id,
        chatId: id,
        role: 'user',
        parts: message.parts
      }).onConflictDoNothing({ target: [schema.messages.chatId, schema.messages.id] })

      await tx.update(schema.chats).set({
        updatedAt: new Date()
      }).where(eq(schema.chats.id, id))

      return existing
    }

    const [row] = await tx.insert(schema.chats).values({
      id,
      title: null,
      userId: user.id
    }).returning()

    if (!row) {
      throw createError({ status: 500, statusText: 'Failed to create chat' })
    }

    await tx.insert(schema.messages).values({
      id: message.id,
      chatId: row.id,
      role: 'user',
      parts: message.parts
    })

    return row
  })

  const detail = await db.query.chats.findFirst({
    where: () => eq(schema.chats.id, id),
    with: {
      messages: {
        orderBy: () => [asc(schema.messages.createdAt), asc(schema.messages.id)]
      }
    }
  })

  if (!detail) {
    throw createError({ status: 500, statusText: 'Failed to load created chat' })
  }

  const { userId: _, state, ...rest } = detail
  return { ...rest, sessionCursor: state ?? null, isOwner: true }
})
