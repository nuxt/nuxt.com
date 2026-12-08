import type { AgentFeedbackReport } from './agent-feedback-schema'

// One contract for agent feedback, shared by `nuxt feedback`, which drafts a report, the review page that
// decodes and edits it, the API that stores it, and admin triage. A report travels to the review page in the URL fragment,
// so nothing reaches nuxt.com before the person at the keyboard selects Send.

export const AGENT_FEEDBACK_SCHEMA_VERSION = 1

/** What the report is about. Covers the framework and the surfaces around it, not just `nuxt`. */
export const AGENT_FEEDBACK_PRODUCTS = ['nuxt', 'nuxt-cli', 'nitro', 'module', 'docs', 'mcp', 'nuxi'] as const

/** Where issues about each product are filed. Modules have no fixed repository. */
export const AGENT_FEEDBACK_REPOS: Partial<Record<typeof AGENT_FEEDBACK_PRODUCTS[number], string>> = {
  'nuxt': 'nuxt/nuxt',
  'docs': 'nuxt/nuxt',
  'nuxt-cli': 'nuxt/cli',
  'nitro': 'nitrojs/nitro',
  'mcp': 'nuxt/nuxt.com',
  'nuxi': 'nuxt/nuxt.com'
}

/** Triage state of a group of reports. `issue` and `duplicate` link to GitHub through `issueUrl`. */
export const AGENT_FEEDBACK_STATUSES = ['new', 'triaged', 'issue', 'duplicate', 'dismissed'] as const

export const AGENT_FEEDBACK_REASONS = [
  'unexpected-behavior',
  'documentation-mismatch',
  'misleading-error',
  'repeated-failed-approach',
  'non-obvious-workaround',
  'missing-capability'
] as const

export const AGENT_FEEDBACK_MODES = ['dev', 'build', 'generate', 'preview', 'test', 'not-applicable'] as const
export const AGENT_FEEDBACK_BUILDERS = ['vite', 'webpack', 'rspack', 'unknown'] as const
export const AGENT_FEEDBACK_REASONING_EFFORTS = ['none', 'minimal', 'low', 'medium', 'high', 'xhigh', 'max', 'unknown'] as const

/** Base64url without padding, UTF-8 safe, in the browser and on the server. */
export function encodeAgentFeedbackReport(report: AgentFeedbackReport): string {
  const bytes = new TextEncoder().encode(JSON.stringify(report))
  let binary = ''
  for (const byte of bytes) binary += String.fromCharCode(byte)
  return btoa(binary).replace(/\+/g, '-').replace(/\//g, '_').replace(/=+$/, '')
}

export function decodeAgentFeedbackReport(encoded: string): { report: AgentFeedbackReport } | { error: string } {
  if (!/^[\w-]+$/.test(encoded)) return { error: 'The report must be unpadded base64url.' }
  let json: unknown
  try {
    const binary = atob(encoded.replace(/-/g, '+').replace(/_/g, '/'))
    json = JSON.parse(new TextDecoder().decode(Uint8Array.from(binary, char => char.charCodeAt(0))))
  } catch {
    return { error: 'The report must contain base64url-encoded JSON.' }
  }
  if (!isAgentFeedbackReport(json)) return { error: 'The report is missing fields or uses values this page does not know.' }
  return { report: json }
}

/**
 * Whether decoded JSON has the shape the review page renders. A plain check, so the page does not ship zod;
 * the API validates the full schema when the report is sent.
 */
function isAgentFeedbackReport(value: any): value is AgentFeedbackReport {
  const strings = (list: unknown) => Array.isArray(list) && list.every(item => typeof item === 'string')
  return value?.schemaVersion === AGENT_FEEDBACK_SCHEMA_VERSION
    && AGENT_FEEDBACK_PRODUCTS.includes(value.product)
    && AGENT_FEEDBACK_REASONS.includes(value.triggerReason)
    && [value.title, value.expected, value.agent, value.agentVersion, value.model].every(field => typeof field === 'string')
    && strings(value.steps) && strings(value.observed)
    && typeof value.setup === 'object' && strings(value.setup?.relevantFeatures ?? [])
    && typeof value.versions === 'object' && value.versions !== null
}

export interface PrivacyFinding {
  field: string
  kind: 'url' | 'path' | 'email' | 'secret' | 'ip' | 'stack-trace'
  match: string
}

const PRIVACY_PATTERNS: { kind: PrivacyFinding['kind'], pattern: RegExp }[] = [
  { kind: 'secret', pattern: /\b(?:sk|pk|rk|ghp|gho|ghu|ghs|github_pat|xox[abpr]|AKIA|eyJ)[\w-]{12,}/g },
  { kind: 'email', pattern: /[\w.+-]+@[\w-]+\.[\w.-]+/g },
  { kind: 'url', pattern: /\bhttps?:\/\/(?!(?:www\.)?nuxt\.com\b|github\.com\/nuxt)[^\s)'"`]+/gi },
  { kind: 'ip', pattern: /\b(?:\d{1,3}\.){3}\d{1,3}\b/g },
  { kind: 'path', pattern: /(?:\/(?:Users|home|var|private|mnt|srv)\/[^\s'"`]+|[A-Z]:\\[^\s'"`]+)/g },
  { kind: 'stack-trace', pattern: /\bat [\w$.<>]+ \(.+:\d+:\d+\)/g }
]

/**
 * Text the protocol tells agents to leave out but that still slipped into a draft. Checked on the review page,
 * so the person sees it before sending, and again by the API, which refuses reports that still contain it.
 */
export function findPrivacyIssues(report: AgentFeedbackReport): PrivacyFinding[] {
  const fields: [string, string][] = [
    ['title', report.title],
    ...report.steps.map((step, i): [string, string] => [`steps.${i}`, step]),
    ...report.observed.map((fact, i): [string, string] => [`observed.${i}`, fact]),
    ['expected', report.expected],
    ...(report.comparison ? [['comparison', report.comparison] as [string, string]] : []),
    ...(report.setup.relevantFeatures ?? []).map((feature, i): [string, string] => [`setup.relevantFeatures.${i}`, feature])
  ]
  const findings: PrivacyFinding[] = []
  for (const [field, value] of fields) {
    for (const { kind, pattern } of PRIVACY_PATTERNS) {
      for (const match of value.matchAll(pattern)) findings.push({ field, kind, match: match[0] })
    }
  }
  return findings
}

const PLACEHOLDERS: Record<PrivacyFinding['kind'], string> = {
  'url': '[url]',
  'path': '[path]',
  'email': '[email]',
  'secret': '[secret]',
  'ip': '[ip]',
  'stack-trace': '[stack frame]'
}

/** Replaces what {@link findPrivacyIssues} finds with placeholders, so a report is safe before anyone reads it. */
export function redactPrivateData(report: AgentFeedbackReport): { report: AgentFeedbackReport, redactions: PrivacyFinding[] } {
  const redactions = findPrivacyIssues(report)
  if (!redactions.length) return { report, redactions }
  const redact = (value: string) => PRIVACY_PATTERNS.reduce((text, { kind, pattern }) => text.replace(pattern, PLACEHOLDERS[kind]), value)
  return {
    redactions,
    report: {
      ...report,
      title: redact(report.title),
      steps: report.steps.map(redact),
      observed: report.observed.map(redact),
      expected: redact(report.expected),
      ...(report.comparison && { comparison: redact(report.comparison) }),
      setup: { ...report.setup, ...(report.setup.relevantFeatures && { relevantFeatures: report.setup.relevantFeatures.map(redact) }) }
    }
  }
}

/**
 * Groups reports about the same problem without an embedding model: the product plus the sorted distinctive words
 * of the title. Two agents hitting the same bug rarely write the same title, so this only merges near-identical
 * ones; triage can merge further by hand.
 */
export function agentFeedbackSignature(report: Pick<AgentFeedbackReport, 'product' | 'module' | 'title'>): string {
  return [report.product, report.module ?? '', ...agentFeedbackKeywords(report.title).sort()].join(':')
}

/** The distinctive words of a title, in title order. */
export function agentFeedbackKeywords(title: string): string[] {
  return [...new Set(title.toLowerCase().match(/[a-z0-9]+/g) ?? [])]
    .filter(word => word.length > 2 && !SIGNATURE_STOP_WORDS.has(word))
}

const SIGNATURE_STOP_WORDS = new Set(['the', 'and', 'for', 'with', 'when', 'not', 'does', 'doesn', 'are', 'from', 'into', 'nuxt', 'should', 'instead', 'but', 'that', 'this'])

export const AGENT_FEEDBACK_REASON_LABELS: Record<typeof AGENT_FEEDBACK_REASONS[number], string> = {
  'unexpected-behavior': 'Unexpected behavior',
  'documentation-mismatch': 'Documentation mismatch',
  'misleading-error': 'Misleading error',
  'repeated-failed-approach': 'Repeated failed approach',
  'non-obvious-workaround': 'Non-obvious workaround',
  'missing-capability': 'Missing capability'
}

/**
 * A GitHub issue drafted from the latest report of a group, for a maintainer to review and file. `url` opens the
 * repository's new issue form with the draft filled in; it is absent for modules, whose repository is not known.
 */
export function agentFeedbackIssueDraft(report: AgentFeedbackReport, reports = 1): { repo?: string, title: string, body: string, url?: string } {
  const versions = Object.entries(report.versions).map(([name, version]) => `${name} ${version}`).join(', ')
  const body = [
    `Coding agents reported this through [agent feedback](https://nuxt.com/agent-feedback)${reports > 1 ? ` ${reports} times` : ''}. The person running the agent reviewed the report before sending it.`,
    '',
    '### Steps to reproduce',
    '',
    ...report.steps.map((step, i) => `${i + 1}. ${step}`),
    '',
    '### What happened',
    '',
    ...report.observed.map(fact => `- ${fact}`),
    '',
    '### What was expected',
    '',
    report.expected,
    ...(report.comparison ? ['', '### Workaround', '', report.comparison] : []),
    '',
    '### Context',
    '',
    `- Reason: ${AGENT_FEEDBACK_REASON_LABELS[report.triggerReason]}`,
    `- Setup: ${[report.setup.mode, report.setup.builder, ...report.setup.relevantFeatures ?? []].join(', ')}`,
    ...(report.module ? [`- Module: \`${report.module}\``] : []),
    ...(report.docsPath ? [`- Docs page: https://nuxt.com${report.docsPath}`] : []),
    ...(versions ? [`- Versions: ${versions}`] : []),
    `- Outcome: ${report.outcome}, ${report.frequency === 'reproduced' ? 'reproduced' : 'seen once'}`
  ].join('\n')
  const repo = AGENT_FEEDBACK_REPOS[report.product]
  return {
    repo,
    title: report.title,
    body,
    ...(repo && { url: `https://github.com/${repo}/issues/new?${new URLSearchParams({ title: report.title, body })}` })
  }
}
