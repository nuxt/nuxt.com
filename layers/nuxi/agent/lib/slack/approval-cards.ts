import { defineSlackRenderer } from 'eve/channels/slack'

/** What an approval card shows: a question as its title, then one plain line per field. */
interface Readable {
  prompt: string
  fields: Record<string, string>
}

type Input = Record<string, unknown>

const DAYS = ['Sunday', 'Monday', 'Tuesday', 'Wednesday', 'Thursday', 'Friday', 'Saturday']
const MONTHS = ['January', 'February', 'March', 'April', 'May', 'June', 'July', 'August', 'September', 'October', 'November', 'December']

function text(value: unknown): string | undefined {
  return typeof value === 'string' && value.trim() ? value.trim() : undefined
}

function ordinal(day: number) {
  const tens = day % 100
  if (tens >= 11 && tens <= 13) return `${day}th`
  return `${day}${['th', 'st', 'nd', 'rd'][day % 10] ?? 'th'}`
}

function plural(count: number, unit: string) {
  return `${count} ${unit}${count === 1 ? '' : 's'}`
}

/** `1,3` and `1-5` as day names, or undefined for anything else, such as a step. */
function cronDays(field: string): string[] | undefined {
  const days: number[] = []
  for (const part of field.split(',')) {
    const range = /^(\d)(?:-(\d))?$/u.exec(part)
    if (!range) return undefined
    const from = Number(range[1])
    const to = Number(range[2] ?? range[1])
    if (from > to || to > 6) return undefined
    for (let day = from; day <= to; day++) days.push(day)
  }
  return days.map(day => DAYS[day]!)
}

function joinWords(words: string[]) {
  return words.length <= 1 ? words.join('') : `${words.slice(0, -1).join(', ')} and ${words.at(-1)}`
}

/**
 * Common cron shapes in words, such as `30 9 * * 1` as "Every Monday at 09:30". Anything else,
 * such as steps or several hours, falls back to the expression itself.
 */
export function describeCron(cron: string): string {
  const fields = cron.trim().split(/\s+/u)
  const [minute, hour, dayOfMonth, month, dayOfWeek] = fields
  const fallback = `On the cron schedule \`${cron.trim()}\``
  if (fields.length !== 5 || month !== '*' || !/^\d{1,2}$/u.test(minute!) || !/^\d{1,2}$/u.test(hour!)) return fallback
  const at = `at ${hour!.padStart(2, '0')}:${minute!.padStart(2, '0')}`

  if (dayOfMonth === '*' && dayOfWeek === '*') return `Every day ${at}`
  if (dayOfMonth === '*') {
    if (dayOfWeek === '1-5') return `Every weekday ${at}`
    const days = cronDays(dayOfWeek!)
    return days ? `Every ${joinWords(days)} ${at}` : fallback
  }
  if (dayOfWeek === '*' && /^\d{1,2}$/u.test(dayOfMonth!)) return `On the ${ordinal(Number(dayOfMonth))} of every month ${at}`
  return fallback
}

/** A schedule's `expression`, in words with its time zone. */
export function describeTiming(expression: unknown): string | undefined {
  if (!expression || typeof expression !== 'object') return undefined
  const { type, cron, at, minutes, timezone } = expression as Input
  const zone = ` (${text(timezone) ?? 'UTC'})`
  if (type === 'cron' && typeof cron === 'string') return describeCron(cron) + zone
  if (type === 'single' && typeof at === 'string') {
    const [date, time] = at.split('T')
    // Parsed as UTC only to read the weekday of a local date.
    const day = new Date(`${date}T00:00:00Z`)
    if (Number.isNaN(day.getTime())) return `Once, at ${at}${zone}`
    return `Once, on ${DAYS[day.getUTCDay()]} ${day.getUTCDate()} ${MONTHS[day.getUTCMonth()]} ${day.getUTCFullYear()} at ${time}${zone}`
  }
  if (type === 'delay' && typeof minutes === 'number') {
    if (minutes % 1440 === 0) return `Once, in ${plural(minutes / 1440, 'day')}`
    if (minutes % 60 === 0) return `Once, in ${plural(minutes / 60, 'hour')}`
    return `Once, in ${plural(minutes, 'minute')}`
  }
  return undefined
}

/** Management names end with `--` and a UUID; people only know the part before it. */
function scheduleName(name: unknown) {
  return (text(name) ?? 'this schedule').replace(/--[0-9a-f]{8}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{12}$/iu, '')
}

const SCHEDULE_ACTIONS: Record<string, (name: string) => string> = {
  create: name => `Create the schedule “${name}”?`,
  update: name => `Change the schedule “${name}”?`,
  delete: name => `Delete the schedule “${name}”?`,
  disable: name => `Pause the schedule “${name}”?`,
  enable: name => `Turn the schedule “${name}” back on?`,
  invoke: name => `Run the schedule “${name}” now?`
}

/** The card for a call, or undefined to keep eve's default. */
export function readableApproval(toolName: string, input: Input): Readable | undefined {
  const schedule = /^schedule__tasks__(\w+)$/u.exec(toolName)?.[1]
  if (schedule && SCHEDULE_ACTIONS[schedule]) {
    const fields: Record<string, string> = {}
    const when = describeTiming(input.expression)
    if (when) fields.When = when
    const payload = (input.payload ?? {}) as Input
    const task = text(payload.task)
    if (task) fields.Task = task
    if (payload.reply) fields.Posts = payload.reply === 'this_thread' ? 'Replies in this thread' : 'A new thread in this conversation each time'
    return { prompt: SCHEDULE_ACTIONS[schedule](scheduleName(input.name)), fields }
  }

  // Asked only for a branch with someone else's open pull request (`githubToolsApproval`).
  if (toolName === 'commit_changes') {
    const message = text(input.message)
    return {
      prompt: `Commit to ${text(input.branch) ?? 'a branch'} in ${text(input.repository) ?? 'nuxt/nuxt.com'}? It's the branch of an open pull request.`,
      fields: message ? { Commit: message } : {}
    }
  }

  // Asked only for pull requests that aren't from a `nuxi/*` branch (`updatePullRequestApproval`).
  if (toolName.endsWith('__publishPullRequestArtifact')) {
    const repository = text(input.owner) && text(input.repo) ? `${input.owner}/${input.repo}` : 'nuxt/nuxt.com'
    const name = text(input.name) ?? 'artifact'
    const fields: Record<string, string> = {
      Type: input.type === 'embedded_html' ? 'Interactive HTML' : 'Markdown'
    }
    const commitSha = text(input.commitSha)
    if (commitSha) fields.Commit = commitSha.slice(0, 8)
    return {
      prompt: `Publish artifact “${name}” to pull request ${repository}#${input.pullNumber ?? '?'}?`,
      fields
    }
  }

  if (toolName.endsWith('__updatePullRequest')) {
    const repository = text(input.owner) && text(input.repo) ? `${input.owner}/${input.repo}` : 'nuxt/nuxt.com'
    const fields: Record<string, string> = {}
    for (const [key, label] of [['title', 'Title'], ['state', 'State'], ['base', 'Base branch'], ['body', 'Description']] as const) {
      const value = text(input[key])
      if (value) fields[label] = value
    }
    if (typeof input.draft === 'boolean') fields.Draft = input.draft ? 'Yes, back to draft' : 'No, ready for review'
    return { prompt: `Edit pull request ${repository}#${input.pullNumber ?? '?'}?`, fields }
  }

  return undefined
}

/**
 * Approval cards show eve's prompt and the raw tool input, so a schedule read as `expression
 * {"type":"cron",…}`. This rewrites both before eve's default renders the card, so its buttons,
 * answered state and limits stay eve's.
 */
export const readableApprovalCards = defineSlackRenderer({
  interactionCard(card, next) {
    const { interaction } = card
    const input = interaction.call?.input
    if (interaction.request.kind !== 'approval' || !interaction.call || !input || typeof input !== 'object' || Array.isArray(input)) {
      return next(card)
    }
    const readable = readableApproval(interaction.call.name, input as Input)
    if (!readable) return next(card)
    return next({
      ...card,
      interaction: {
        ...interaction,
        request: { ...interaction.request, prompt: readable.prompt },
        call: { ...interaction.call, input: readable.fields }
      }
    })
  }
})
