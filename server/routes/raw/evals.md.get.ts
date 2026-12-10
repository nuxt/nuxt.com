import { getAgentSiteUrl } from '#agent-discovery'
import rawData from '~~/public/agent-results.json'

interface Row {
  model: string
  agent: string
  timestamp: string
  successRate: number
  passAt1?: number
  passAt1Interval?: [number, number]
  avgDuration?: number
  avgCost?: number
  tier: 1 | 2
}

// Same order as the table on /evals, which compares success rates as whole percents.
function sortRows(a: Row, b: Row): number {
  const aSuccess = Math.round(a.successRate * 100)
  const bSuccess = Math.round(b.successRate * 100)
  if (bSuccess !== aSuccess) return bSuccess - aSuccess
  const aPassAt1 = a.passAt1 ?? -1
  const bPassAt1 = b.passAt1 ?? -1
  if (bPassAt1 !== aPassAt1) return bPassAt1 - aPassAt1
  const aCost = a.avgCost ?? Infinity
  const bCost = b.avgCost ?? Infinity
  if (aCost !== bCost) return aCost - bCost
  return new Date(b.timestamp).getTime() - new Date(a.timestamp).getTime()
}

function formatDate(timestamp: string, month: 'long' | 'short' = 'long'): string {
  return new Date(timestamp).toLocaleDateString('en-US', { month, day: 'numeric', year: 'numeric', timeZone: 'UTC' })
}

const percent = (value?: number) => value == null ? 'N/A' : `${Math.round(value * 100)}%`
const firstTry = (row: Row) => row.passAt1Interval ? `${percent(row.passAt1)} (${formatInterval(row.passAt1Interval)})` : percent(row.passAt1)
const seconds = (value?: number) => value ? `${value.toFixed(2)}s` : 'N/A'
const cost = (value?: number | null) => value == null ? 'N/A' : `$${value.toFixed(3)}`

export default defineEventHandler((event) => {
  const domain = getAgentSiteUrl(event)
  const experiments = new Map(rawData.metadata.experiments.map(experiment => [experiment.name, experiment]))

  const rows = Object.entries(rawData.results).map(([name, evals]): Row => {
    const experiment = experiments.get(name)
    return {
      model: experiment?.modelName || name,
      agent: experiment?.agentHarness || 'Unknown',
      timestamp: experiment?.timestamp || '',
      successRate: evals.length ? evals.filter(e => e.result.success).length / evals.length : 0,
      passAt1: experiment?.passAt1,
      passAt1Interval: experiment?.passAt1 != null ? wilsonInterval(evals.filter(e => e.result.firstRunSuccess).length, evals.length) : undefined,
      avgDuration: experiment?.avgDuration,
      avgCost: experiment?.avgCostUsd ?? undefined,
      tier: experiment?.tier === 2 ? 2 : 1
    }
  }).sort(sortRows)

  const current = rows.filter(row => row.tier === 1)
  const previous = rows.filter(row => row.tier === 2)

  // How many current models pass each eval. A current model that hasn't run an eval yet counts as not passed.
  const currentNames = Object.keys(rawData.results).filter(name => experiments.get(name)?.tier !== 2)
  const evalPaths = [...new Set(currentNames.flatMap(name => rawData.results[name as keyof typeof rawData.results].map(e => e.evalPath)))].sort()
  const passes = (evalPath: string) => currentNames.filter(name =>
    rawData.results[name as keyof typeof rawData.results].some(e => e.evalPath === evalPath && e.result.success)
  ).length

  const lines: string[] = [
    '# Nuxt AI Agent Evaluations',
    '',
    '> Performance results of AI coding agents on Nuxt code generation tasks, measuring success rate and execution time.',
    '',
    `- **Last run date:** ${formatDate(rawData.metadata.exportedAt)}`,
    '- **Source:** https://github.com/nuxt/nuxt-evals',
    `- **Web page:** ${domain}/evals`,
    '',
    '## Current models',
    '',
    'Rerun whenever the evals change.',
    '',
    '| Model | Agent | Success Rate | First-Try Rate | Avg Duration | Avg List Cost |',
    '| --- | --- | --- | --- | --- | --- |',
    ...current.map(row => `| ${row.model} | ${row.agent} | ${percent(row.successRate)} | ${firstTry(row)} | ${seconds(row.avgDuration)} | ${cost(row.avgCost)} |`),
    ''
  ]

  if (previous.length) {
    lines.push(
      '## Previous models',
      '',
      'Superseded models keep their last results, dated by their last run. Not rerun.',
      '',
      '| Model | Last run | Agent | Success Rate | First-Try Rate | Avg Duration | Avg List Cost |',
      '| --- | --- | --- | --- | --- | --- | --- |',
      ...previous.map(row => `| ${row.model} | ${formatDate(row.timestamp, 'short')} | ${row.agent} | ${percent(row.successRate)} | ${firstTry(row)} | ${seconds(row.avgDuration)} | ${cost(row.avgCost)} |`),
      ''
    )
  }

  lines.push(
    '## Evals',
    '',
    `How many of the ${currentNames.length} current models pass each eval.`,
    '',
    '| Eval | Current models passing |',
    '| --- | --- |',
    ...evalPaths.map(evalPath => `| \`${evalPath}\` | ${passes(evalPath)}/${currentNames.length} |`),
    '',
    '## How scoring works',
    '',
    '- **Evals:** Each eval is a Nuxt app with a task prompt. The agent works on it in a clean sandbox, then the app has to build and pass the eval\'s Vitest checks.',
    '- **Success Rate:** Passed on any of 4 attempts. An eval a current model hasn\'t run yet counts as failed.',
    '- **First-Try Rate:** Passed on the first attempt, with its 95% Wilson confidence interval. There is one first attempt per eval, so the interval is wide. Breaks ties, then the cheaper model goes first.',
    '- **Avg Duration:** Mean time per eval.',
    '- **Avg List Cost:** Mean cost per eval at public list prices. A guide, not a bill.',
    ''
  )

  setResponseHeader(event, 'Content-Type', 'text/markdown; charset=utf-8')
  setResponseHeader(event, 'Link', [
    `<${domain}/evals>; rel="canonical"`,
    `<${domain}/evals>; rel="alternate"; type="text/html"`
  ].join(', '))
  return lines.join('\n')
})
