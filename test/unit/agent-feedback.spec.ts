import { describe, expect, it } from 'vitest'
import {
  agentFeedbackIssueDraft,
  agentFeedbackSignature,
  decodeAgentFeedbackReport,
  encodeAgentFeedbackReport,
  findPrivacyIssues,
  redactPrivateData
} from '../../shared/utils/agent-feedback'
import { agentFeedbackReportSchema, type AgentFeedbackReport } from '../../shared/utils/agent-feedback-schema'

function report(overrides: Partial<AgentFeedbackReport> = {}): AgentFeedbackReport {
  return {
    schemaVersion: 1,
    product: 'nuxt',
    triggerReason: 'unexpected-behavior',
    title: 'useFetch with a reactive key refetches twice after navigation',
    setup: { mode: 'dev', builder: 'vite', relevantFeatures: ['useFetch'] },
    steps: ['Create a page that calls useFetch with a computed key.'],
    observed: ['Two identical requests per navigation.'],
    expected: 'One request per key change.',
    frequency: 'reproduced',
    outcome: 'worked-around',
    versions: { nuxt: '4.7.1' },
    agent: 'Amp',
    agentVersion: 'unknown',
    model: 'claude-opus-5-5',
    reasoningEffort: 'high',
    ...overrides
  }
}

describe('agent feedback reports', () => {
  it('round-trips non-ASCII text through the URL-safe encoding', () => {
    const original = report({ expected: 'Une requête — pas deux 🚀' })
    const encoded = encodeAgentFeedbackReport(original)

    expect(encoded).toMatch(/^[\w-]+$/)
    expect(decodeAgentFeedbackReport(encoded)).toEqual({ report: original })
  })

  it('rejects a report the review page cannot render', () => {
    const encode = (value: unknown) => Buffer.from(JSON.stringify(value)).toString('base64url')
    const { steps: _, ...withoutSteps } = report()

    expect(decodeAgentFeedbackReport(encode(withoutSteps))).toHaveProperty('error')
    expect(decodeAgentFeedbackReport(encode(report({ product: 'vue' as AgentFeedbackReport['product'] })))).toHaveProperty('error')
  })

  it('refuses a module report without the module name, and unknown fields, when sent', () => {
    expect(agentFeedbackReportSchema.safeParse(report({ product: 'module' })).error?.issues[0]?.path).toEqual(['module'])
    expect(agentFeedbackReportSchema.safeParse({ ...report(), sourceCode: 'x' }).success).toBe(false)
  })

  it('flags private data but allows nuxt.com docs links', () => {
    const findings = findPrivacyIssues(report({
      steps: ['Open /Users/jane/acme-shop/app.vue and call https://api.acme.dev/orders.'],
      observed: ['See https://nuxt.com/docs/4.x/getting-started/data-fetching for the documented behavior.']
    }))

    expect(findings.map(f => [f.field, f.kind])).toEqual([
      ['steps.0', 'url'],
      ['steps.0', 'path']
    ])
  })

  it('redacts private data into placeholders that pass the privacy check', () => {
    const { report: redacted, redactions } = redactPrivateData(report({
      steps: ['Open /Users/jane/acme-shop/app.vue, then call https://api.acme.dev/orders with ghp_abcdefghijklmnop1234.']
    }))

    expect(redactions.map(r => r.kind).sort()).toEqual(['path', 'secret', 'url'])
    expect(redacted.steps[0]).toBe('Open [path] then call [url] with [secret].')
    expect(findPrivacyIssues(redacted)).toEqual([])
  })

  it('groups reports by product and distinctive title words, not word order', () => {
    const a = agentFeedbackSignature(report({ title: 'useFetch refetches twice after navigation' }))
    const b = agentFeedbackSignature(report({ title: 'After navigation, useFetch refetches twice' }))
    const otherProduct = agentFeedbackSignature(report({ product: 'docs', title: 'useFetch refetches twice after navigation' }))

    expect(a).toBe(b)
    expect(a).not.toBe(otherProduct)
  })

  it('drafts a GitHub issue in the product repository that survives the new-issue URL', () => {
    const draft = agentFeedbackIssueDraft(report({ product: 'nuxt-cli', steps: ['Run `nuxt typecheck` & read #1 of the output.'] }), 3)
    const params = new URL(draft.url!).searchParams

    expect(draft.url).toMatch(/^https:\/\/github\.com\/nuxt\/cli\/issues\/new\?/)
    expect(params.get('title')).toBe(draft.title)
    expect(params.get('body')).toContain('1. Run `nuxt typecheck` & read #1 of the output.')
    expect(params.get('body')).toContain('3 times')
    expect(agentFeedbackIssueDraft(report({ product: 'module', module: '@nuxt/image' })).url).toBeUndefined()
  })
})
