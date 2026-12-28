import { historicalVarCvar } from './metrics'
import { mulberry32 } from './prng'
import { percentile } from './stats'
import type { MonteCarloResult } from './types'

export const MONTE_CARLO_PATHS = 1000
export const MONTE_CARLO_SEED = 1000

/**
 * Seeded bootstrap of daily net returns. Each path draws `horizonDays` returns
 * with replacement and compounds them. VaR/CVaR are reported as positive losses.
 */
export function runMonteCarlo(
  dailyReturns: number[],
  options?: { paths?: number; horizonDays?: number; seed?: number },
): MonteCarloResult {
  const paths = options?.paths ?? MONTE_CARLO_PATHS
  const horizonDays = options?.horizonDays ?? Math.min(252, Math.max(dailyReturns.length, 1))
  const seed = options?.seed ?? MONTE_CARLO_SEED
  const rng = mulberry32(seed)
  const terminalReturns: number[] = []

  if (dailyReturns.length === 0) {
    return {
      paths,
      horizonDays,
      seed,
      var95: 0,
      cvar95: 0,
      medianTerminal: 0,
      p05Terminal: 0,
      p95Terminal: 0,
      histogram: [],
      terminalReturns: [],
    }
  }

  for (let p = 0; p < paths; p++) {
    let wealth = 1
    for (let d = 0; d < horizonDays; d++) {
      const idx = Math.floor(rng() * dailyReturns.length)
      wealth *= 1 + dailyReturns[idx]!
    }
    terminalReturns.push(wealth - 1)
  }

  const { var95, cvar95 } = historicalVarCvar(terminalReturns, 0.05)
  const min = Math.min(...terminalReturns)
  const max = Math.max(...terminalReturns)
  const bins = 24
  const width = Math.max((max - min) / bins, 1e-6)
  const histogram = Array.from({ length: bins }, (_, i) => ({
    binStart: min + i * width,
    binEnd: min + (i + 1) * width,
    count: 0,
  }))
  for (const r of terminalReturns) {
    let i = Math.floor((r - min) / width)
    if (i >= bins) i = bins - 1
    if (i < 0) i = 0
    histogram[i]!.count += 1
  }

  return {
    paths,
    horizonDays,
    seed,
    var95,
    cvar95,
    medianTerminal: percentile(terminalReturns, 0.5),
    p05Terminal: percentile(terminalReturns, 0.05),
    p95Terminal: percentile(terminalReturns, 0.95),
    histogram,
    terminalReturns,
  }
}
