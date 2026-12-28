import { correlation, stdev } from './stats'
import type { FeatureVector, MarketBar } from './types'

export const FEATURE_NAMES: (keyof FeatureVector)[] = [
  'vol20',
  'vol60',
  'eqBondCorr60',
  'trend60',
  'rollingDD',
]

export const FEATURE_WARMUP = 60

/**
 * Features used to decide weights for day `t` (0-based).
 * Uses returns on days `0 .. t-1` only. Day `t` itself is never read.
 * Returns null until 60 prior observations exist.
 */
export function extractFeaturesAt(bars: MarketBar[], t: number): FeatureVector | null {
  if (t < FEATURE_WARMUP) return null
  const end = t // exclusive: last usable index is t-1
  const eq: number[] = []
  const bond: number[] = []
  for (let i = 0; i < end; i++) {
    eq.push(bars[i]!.returns.EQ)
    bond.push(bars[i]!.returns.BOND)
  }

  const eq20 = eq.slice(end - 20, end)
  const eq60 = eq.slice(end - 60, end)
  const bond60 = bond.slice(end - 60, end)

  const vol20 = stdev(eq20) * Math.sqrt(252)
  const vol60 = stdev(eq60) * Math.sqrt(252)
  const eqBondCorr60 = correlation(eq60, bond60)

  let trend60 = 1
  for (const r of eq60) trend60 *= 1 + r
  trend60 -= 1

  let peak = 1
  let level = 1
  const eqPath = eq.slice(end - 60, end)
  let rollingDD = 0
  for (const r of eqPath) {
    level *= 1 + r
    if (level > peak) peak = level
    const dd = level / peak - 1
    if (dd < rollingDD) rollingDD = dd
  }

  return { vol20, vol60, eqBondCorr60, trend60, rollingDD }
}

export function featureToArray(f: FeatureVector): number[] {
  return FEATURE_NAMES.map((name) => f[name])
}

/** Trailing sample covariance of all five assets using returns strictly before day t. */
export function trailingCovariance(bars: MarketBar[], t: number, window = 60): number[][] {
  const end = t
  const start = Math.max(0, end - window)
  const n = end - start
  const series = [
    [] as number[],
    [] as number[],
    [] as number[],
    [] as number[],
    [] as number[],
  ]
  for (let i = start; i < end; i++) {
    const r = bars[i]!.returns
    series[0]!.push(r.EQ)
    series[1]!.push(r.BOND)
    series[2]!.push(r.GOLD)
    series[3]!.push(r.CMDTY)
    series[4]!.push(r.CASH)
  }
  const cov = Array.from({ length: 5 }, () => Array<number>(5).fill(0))
  if (n < 5) {
    for (let i = 0; i < 5; i++) cov[i]![i] = 1e-6
    return cov
  }
  const means = series.map((s) => s.reduce((a, b) => a + b, 0) / n)
  for (let i = 0; i < 5; i++) {
    for (let j = i; j < 5; j++) {
      let s = 0
      for (let k = 0; k < n; k++) {
        s += (series[i]![k]! - means[i]!) * (series[j]![k]! - means[j]!)
      }
      const v = s / (n - 1)
      cov[i]![j] = v
      cov[j]![i] = v
    }
  }
  return cov
}

export function portfolioVolAnn(weights: number[], covDaily: number[][]): number {
  let v = 0
  for (let i = 0; i < 5; i++) {
    for (let j = 0; j < 5; j++) {
      v += weights[i]! * weights[j]! * covDaily[i]![j]!
    }
  }
  return Math.sqrt(Math.max(v, 0)) * Math.sqrt(252)
}
