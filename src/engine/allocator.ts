import { portfolioVolAnn } from './features'
import type { BacktestConfig, RegimeProbs, Weights } from './types'
import { ASSETS, cloneWeights, emptyWeights, normalizeWeights, weightsToArray } from './types'

export const REGIME_TARGET_WEIGHTS: Record<'calm' | 'inflation' | 'crisis', Weights> = {
  calm: { EQ: 0.62, BOND: 0.28, GOLD: 0.05, CMDTY: 0.0, CASH: 0.05 },
  inflation: { EQ: 0.22, BOND: 0.08, GOLD: 0.28, CMDTY: 0.27, CASH: 0.15 },
  crisis: { EQ: 0.12, BOND: 0.22, GOLD: 0.18, CMDTY: 0.05, CASH: 0.43 },
}

export const CLASSIC_6040: Weights = { EQ: 0.6, BOND: 0.4, GOLD: 0, CMDTY: 0, CASH: 0 }
export const EQUAL_WEIGHT: Weights = { EQ: 0.2, BOND: 0.2, GOLD: 0.2, CMDTY: 0.2, CASH: 0.2 }
export const ALL_EQUITY: Weights = { EQ: 1, BOND: 0, GOLD: 0, CMDTY: 0, CASH: 0 }

export function blendRegimeWeights(probs: RegimeProbs): Weights {
  const out = emptyWeights()
  for (const asset of ASSETS) {
    out[asset] =
      probs.calm * REGIME_TARGET_WEIGHTS.calm[asset] +
      probs.inflation * REGIME_TARGET_WEIGHTS.inflation[asset] +
      probs.crisis * REGIME_TARGET_WEIGHTS.crisis[asset]
  }
  return normalizeWeights(out)
}

export function applyVolTarget(
  weights: Weights,
  covDaily: number[][],
  volTargetPct: number,
): Weights {
  const target = Math.max(volTargetPct, 1) / 100
  const w = weightsToArray(weights)
  const vol = portfolioVolAnn(w, covDaily)
  if (vol <= target || vol < 1e-8) return cloneWeights(weights)

  const scale = target / vol
  const scaled = emptyWeights()
  let risky = 0
  for (const asset of ASSETS) {
    if (asset === 'CASH') continue
    scaled[asset] = weights[asset] * scale
    risky += scaled[asset]
  }
  scaled.CASH = Math.max(0, 1 - risky)
  return normalizeWeights(scaled)
}

export function targetDrawdownGuardWeights(
  probs: RegimeProbs,
  covDaily: number[][],
  config: BacktestConfig,
): Weights {
  const blended = blendRegimeWeights(probs)
  return applyVolTarget(blended, covDaily, config.volTargetPct)
}

export function driftWeights(weights: Weights, returns: Weights): Weights {
  const grown = emptyWeights()
  let total = 0
  for (const asset of ASSETS) {
    grown[asset] = weights[asset] * (1 + returns[asset])
    total += grown[asset]
  }
  if (total <= 0) return cloneWeights(weights)
  for (const asset of ASSETS) grown[asset] /= total
  return grown
}

export function turnoverTwoWay(from: Weights, to: Weights): number {
  let s = 0
  for (const asset of ASSETS) s += Math.abs(to[asset] - from[asset])
  return s
}

export function maxWeightGap(a: Weights, b: Weights): number {
  let m = 0
  for (const asset of ASSETS) m = Math.max(m, Math.abs(a[asset] - b[asset]))
  return m
}

export function shouldRebalance(current: Weights, target: Weights, bandPct: number): boolean {
  return maxWeightGap(current, target) >= bandPct / 100
}

export function costRate(config: BacktestConfig): number {
  return (config.transactionCostBps + config.slippageBps) / 10_000
}
