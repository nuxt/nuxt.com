/**
 * 95% Wilson score interval for `passes` out of `trials`, as fractions.
 * The first-try rate is one trial per eval, so `trials` is the number of evals.
 */
export function wilsonInterval(passes: number, trials: number): [number, number] {
  if (!trials) return [0, 0]
  const z = 1.959964
  const p = passes / trials
  const denominator = 1 + (z * z) / trials
  const center = (p + (z * z) / (2 * trials)) / denominator
  const margin = (z * Math.sqrt((p * (1 - p)) / trials + (z * z) / (4 * trials * trials))) / denominator
  return [Math.max(0, center - margin), Math.min(1, center + margin)]
}

/** Formats an interval as whole percents, like `84–99%`. */
export function formatInterval([low, high]: [number, number]): string {
  return `${Math.round(low * 100)}–${Math.round(high * 100)}%`
}

export const EVAL_CATEGORIES = ['Nuxt', 'Nuxt UI', 'Nuxt Content'] as const

export type EvalCategory = typeof EVAL_CATEGORIES[number]

export function getEvalCategory(evalPath: string): EvalCategory {
  if (evalPath.startsWith('nuxt-ui-')) return 'Nuxt UI'
  if (evalPath.startsWith('nuxt-content-')) return 'Nuxt Content'
  return 'Nuxt'
}
