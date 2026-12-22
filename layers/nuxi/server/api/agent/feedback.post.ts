import { useLogger, createError } from 'evlog'
import { $fetch } from 'ofetch'
import { z } from 'zod'
import { asc, eq } from 'drizzle-orm'
import { checkBotId } from 'botid/server'
import { defineHandler, readValidatedBody, useRuntimeConfig } from 'nuxt/server'

const LINEAR_API = 'https://api.linear.app/graphql'
const MAX_TRANSCRIPT_CHARS = 3000

const transcriptMessageSchema = z.object({
  role: z.enum(['user', 'assistant']),
  text: z.string().min(1).max(2000)
})

const bodySchema = z.object({
  chatId: z.string().min(1).max(128),
  title: z.string().min(1).max(80),
  summary: z.string().min(1).max(2000),
  userFeedback: z.string().max(2000).optional(),
  messages: z.array(transcriptMessageSchema).max(50).optional()
})

type MessagePart = { type: string, text?: string }
type StoredMessage = { id: string, role: string, parts: MessagePart[] }
type TranscriptEntry = { role: string, text: string }

function extractText(parts: MessagePart[]): string {
  return parts
    .filter(p => p.type === 'text' && p.text)
    .map(p => p.text!.trim())
    .join(' ')
}

function formatTranscript(entries: TranscriptEntry[]): string {
  const lines: string[] = []
  for (const entry of entries) {
    const role = entry.role === 'user' ? 'User' : 'Agent'
    const text = entry.text.trim()
    if (text) lines.push(`**${role}:** ${text}`)
  }
  const full = lines.join('\n\n')
  if (full.length <= MAX_TRANSCRIPT_CHARS) return full
  return full.slice(0, MAX_TRANSCRIPT_CHARS) + '\n\n_…conversation truncated_'
}

function buildTranscript(messages: StoredMessage[]): string {
  return formatTranscript(messages.map(msg => ({ role: msg.role, text: extractText(msg.parts) })))
}

function buildIssueBody(params: {
  summary: string
  userFeedback?: string
  transcript: string
  chatId: string
  authenticated: boolean
  createdAt: Date
}): string {
  const sections: string[] = []

  if (params.userFeedback?.trim()) {
    sections.push(`## User feedback\n\n${params.userFeedback.trim()}`)
  }

  sections.push(`## Summary\n\n${params.summary}`)

  const meta = [
    `**Chat ID:** \`${params.chatId}\``,
    `**Session:** ${params.authenticated ? 'Signed-in user' : 'Anonymous'}`,
    `**Date:** ${params.createdAt.toISOString()}`
  ].join('\n')

  sections.push(`## Metadata\n\n${meta}`)

  if (params.transcript) {
    sections.push(`## Conversation transcript\n\n${params.transcript}`)
  }

  return sections.join('\n\n---\n\n')
}

export default defineHandler(async (event) => {
  const verification = await checkBotId()
  if (verification.isBot) {
    throw createError({ status: 403, message: 'Forbidden', why: 'Request failed bot verification.' })
  }

  const { chatId, title, summary, userFeedback, messages } = await readValidatedBody(event, bodySchema.parse)

  const session = await getUserSession(event)
  const user = session.user
  const principalId = user?.id ?? await getRateLimitPrincipalId(event)
  if (!principalId) {
    throw createError({ status: 401, message: 'Unauthorized', why: 'No user or anonymous chat session found.' })
  }

  const log = useLogger(event)
  let transcript: string
  let createdAt: Date

  if (user) {
    const [chat] = await db
      .select({
        id: schema.chats.id,
        userId: schema.chats.userId,
        createdAt: schema.chats.createdAt
      })
      .from(schema.chats)
      .where(eq(schema.chats.id, chatId))
      .limit(1)

    if (!chat || chat.userId !== user.id) {
      throw createError({ message: 'Forbidden', status: 403, why: 'You do not own this chat.' })
    }

    const storedMessages = await db
      .select({
        id: schema.messages.id,
        role: schema.messages.role,
        parts: schema.messages.parts
      })
      .from(schema.messages)
      .where(eq(schema.messages.chatId, chat.id))
      .orderBy(asc(schema.messages.createdAt))

    transcript = buildTranscript(storedMessages as StoredMessage[])
    createdAt = chat.createdAt
  } else {
    // Anonymous chats are not persisted to the DB, so never read `schema.chats` here.
    transcript = formatTranscript(messages ?? [])
    createdAt = new Date()
  }

  log.set({
    user: { id: principalId, authenticated: Boolean(user) },
    feedback: { chatId, title, hasUserFeedback: !!userFeedback }
  })

  const { apiKey, teamId, projectId } = useRuntimeConfig().linear
  if (!apiKey || !teamId || !projectId) {
    throw createError({ message: 'Linear integration not configured', status: 503, why: 'The NUXT_LINEAR_API_KEY, NUXT_LINEAR_TEAM_ID, or NUXT_LINEAR_PROJECT_ID environment variables are missing.' })
  }

  await consumeFeedbackRateLimit(event, { principalId, authenticated: Boolean(user) })

  const description = buildIssueBody({
    summary,
    userFeedback,
    transcript,
    chatId,
    authenticated: Boolean(user),
    createdAt
  })

  const mutation = `
    mutation IssueCreate($input: IssueCreateInput!) {
      issueCreate(input: $input) {
        success
        issue { id url }
      }
    }
  `

  const response = await $fetch<{
    data: { issueCreate: { success: boolean, issue: { id: string, url: string } } }
  }>(LINEAR_API, {
    method: 'POST',
    headers: {
      'Authorization': apiKey,
      'Content-Type': 'application/json'
    },
    body: {
      query: mutation,
      variables: {
        input: {
          teamId,
          projectId,
          title: `[Agent] ${title}`,
          description
        }
      }
    }
  })

  const issue = response.data?.issueCreate?.issue
  if (!issue?.url) {
    throw createError({ message: 'Failed to create Linear issue', status: 500, why: 'The Linear API did not return an issue URL.' })
  }

  log.set({ linear: { issueUrl: issue.url } })

  return { url: issue.url }
})
