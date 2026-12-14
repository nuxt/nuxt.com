export interface EvalResultItem {
  evalPath: string
  // A current model hasn't run this eval yet; it counts as not passed.
  notAvailable?: boolean
  costUsd?: number
  result: {
    success: boolean
    duration: number
    firstRunSuccess?: boolean
    passedRuns?: number
    totalRuns?: number
  }
}

export interface ModelRow {
  model: string
  agent: string
  timestamp: string
  totalEvals: number
  successes: number
  successRate: number
  passAt1?: number
  // 95% Wilson interval for passAt1, one trial per eval.
  passAt1Interval?: [number, number]
  avgDuration: number
  avgCost?: number
  tier: 1 | 2
  evals: EvalResultItem[]
}
