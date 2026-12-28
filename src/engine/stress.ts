import type { DayRecord, StressScenarioResult, Weights } from './types'
import { ASSETS, emptyWeights } from './types'

function shockPortfolio(weights: Weights, shocks: Weights): number {
  let r = 0
  for (const a of ASSETS) r += weights[a] * shocks[a]
  return r
}

export function runStressTests(lastDay: DayRecord | undefined, lastEquity: number): StressScenarioResult[] {
  const weights = lastDay?.weights ?? { EQ: 0.6, BOND: 0.4, GOLD: 0, CMDTY: 0, CASH: 0 }

  const crash = emptyWeights()
  crash.EQ = -0.2
  crash.BOND = 0.03
  crash.GOLD = 0.04
  crash.CMDTY = -0.08
  crash.CASH = 0

  // +200 bps with ~7y Treasury duration ≈ -14% bond price; equities typically reprice lower.
  const rates = emptyWeights()
  rates.EQ = -0.06
  rates.BOND = -0.14
  rates.GOLD = -0.03
  rates.CMDTY = 0.02
  rates.CASH = 0.0008

  // Correlation spike: simultaneous equity and bond loss, gold mixed.
  const corr = emptyWeights()
  corr.EQ = -0.08
  corr.BOND = -0.06
  corr.GOLD = -0.01
  corr.CMDTY = -0.03
  corr.CASH = 0

  const scenarios: { id: string; name: string; description: string; shocks: Weights }[] = [
    {
      id: 'eq-crash',
      name: '-20% Equity Crash',
      description: 'Instantaneous equity gap-down with a modest flight-to-quality bid in bonds and gold.',
      shocks: crash,
    },
    {
      id: 'rate-shock',
      name: '+200 bps Rate Shock',
      description: 'Parallel +200 bp yield jump. Bonds marked with 7-year duration; equities de-rate.',
      shocks: rates,
    },
    {
      id: 'corr-spike',
      name: 'Correlation Spike to +0.7',
      description: 'Equities and bonds fall together, the 60/40 hedge fails, cash is the residual buffer.',
      shocks: corr,
    },
  ]

  return scenarios.map((s) => {
    const portfolioShock = shockPortfolio(weights, s.shocks)
    return {
      id: s.id,
      name: s.name,
      description: s.description,
      portfolioShock,
      shockedEquity: lastEquity * (1 + portfolioShock),
      assetShocks: s.shocks,
    }
  })
}
