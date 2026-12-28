import { extractFeaturesAt, featureToArray, FEATURE_NAMES } from './features'
import { mean, softmax, stdev } from './stats'
import type {
  FeatureVector,
  GaussianRegimeModel,
  MarketBar,
  RegimeId,
  RegimeProbs,
} from './types'
import { REGIMES } from './types'

function heuristicLabel(f: FeatureVector, volCut: number, crisisVol: number): RegimeId {
  if (f.vol20 >= crisisVol || (f.vol20 >= volCut && f.rollingDD <= -0.08)) return 'crisis'
  if (f.eqBondCorr60 >= 0.12 && (f.trend60 <= 0.02 || f.vol60 >= volCut * 0.9)) return 'inflation'
  if (f.eqBondCorr60 >= 0.22) return 'inflation'
  return 'calm'
}

function standardizeFit(rows: number[][]): { mean: number[]; std: number[] } {
  const d = rows[0]?.length ?? 0
  const mu: number[] = []
  const sd: number[] = []
  for (let j = 0; j < d; j++) {
    const col = rows.map((r) => r[j]!)
    mu.push(mean(col))
    sd.push(Math.max(stdev(col), 1e-6))
  }
  return { mean: mu, std: sd }
}

function applyScale(row: number[], mu: number[], sd: number[]): number[] {
  return row.map((v, j) => (v - mu[j]!) / sd[j]!)
}

/**
 * Fit a diagonal Gaussian regime model on the calibration window only.
 * Features on day t use data through t-1, and only days with t <= splitIndex
 * (so the last used return is at most splitIndex-1) enter the fit.
 */
export function fitRegimeModel(bars: MarketBar[], splitIndex: number): GaussianRegimeModel {
  const raw: { t: number; x: number[]; f: FeatureVector }[] = []
  for (let t = 1; t <= splitIndex; t++) {
    const f = extractFeaturesAt(bars, t)
    if (!f) continue
    raw.push({ t, x: featureToArray(f), f })
  }
  if (raw.length < 30) {
    throw new Error('Calibration window is too short to fit the regime classifier.')
  }

  const vols = raw.map((r) => r.f.vol20).sort((a, b) => a - b)
  const volCut = vols[Math.floor(vols.length * 0.7)] ?? 0.16
  const crisisVol = vols[Math.floor(vols.length * 0.88)] ?? 0.22

  const labels = raw.map((r) => heuristicLabel(r.f, volCut, crisisVol))
  const matrix = raw.map((r) => r.x)
  const scaler = standardizeFit(matrix)
  const scaled = matrix.map((row) => applyScale(row, scaler.mean, scaler.std))

  const means = {} as Record<RegimeId, number[]>
  const variances = {} as Record<RegimeId, number[]>
  const trainCounts = { calm: 0, inflation: 0, crisis: 0 } as Record<RegimeId, number>
  const priors = { calm: 0, inflation: 0, crisis: 0 } as RegimeProbs

  for (const regime of REGIMES) {
    const rows = scaled.filter((_, i) => labels[i] === regime)
    trainCounts[regime] = rows.length
    priors[regime] = rows.length / scaled.length
    const d = FEATURE_NAMES.length
    if (rows.length === 0) {
      means[regime] = Array<number>(d).fill(0)
      variances[regime] = Array<number>(d).fill(1)
      continue
    }
    const mu = Array<number>(d).fill(0)
    for (const row of rows) {
      for (let j = 0; j < d; j++) mu[j]! += row[j]!
    }
    for (let j = 0; j < d; j++) mu[j]! /= rows.length
    const va = Array<number>(d).fill(0)
    for (const row of rows) {
      for (let j = 0; j < d; j++) {
        const diff = row[j]! - mu[j]!
        va[j]! += diff * diff
      }
    }
    for (let j = 0; j < d; j++) va[j] = Math.max(va[j]! / Math.max(rows.length - 1, 1), 0.05)
    means[regime] = mu
    variances[regime] = va
  }

  // If a regime never appeared in-sample, seed a prototype so OOS days can still map.
  if (trainCounts.crisis === 0) {
    means.crisis = [1.6, 1.3, 0.1, -1.2, -1.4]
    variances.crisis = [0.4, 0.4, 0.6, 0.6, 0.6]
    priors.crisis = 0.08
  }
  if (trainCounts.inflation === 0) {
    means.inflation = [0.4, 0.5, 1.3, -0.4, -0.3]
    variances.inflation = [0.5, 0.5, 0.4, 0.6, 0.6]
    priors.inflation = 0.12
  }

  return {
    featureNames: FEATURE_NAMES,
    scalerMean: scaler.mean,
    scalerStd: scaler.std,
    means,
    variances,
    priors,
    trainCounts,
    calibrationEndIndex: splitIndex,
  }
}

function logLikelihood(x: number[], mu: number[], variance: number[]): number {
  let ll = 0
  for (let j = 0; j < x.length; j++) {
    const v = variance[j]!
    const d = x[j]! - mu[j]!
    ll += -0.5 * (Math.log(2 * Math.PI * v) + (d * d) / v)
  }
  return ll
}

export function classifyFeatures(
  model: GaussianRegimeModel,
  features: FeatureVector,
): { regime: RegimeId; probs: RegimeProbs } {
  const raw = featureToArray(features)
  const x = applyScale(raw, model.scalerMean, model.scalerStd)
  const logits = REGIMES.map((regime) => {
    const prior = Math.max(model.priors[regime], 1e-4)
    return logLikelihood(x, model.means[regime], model.variances[regime]) + Math.log(prior)
  })
  const sm = softmax(logits)
  const probs: RegimeProbs = {
    calm: sm[0]!,
    inflation: sm[1]!,
    crisis: sm[2]!,
  }
  let regime: RegimeId = 'calm'
  let best = -1
  for (const id of REGIMES) {
    if (probs[id] > best) {
      best = probs[id]
      regime = id
    }
  }
  return { regime, probs }
}

export function classifyAt(
  model: GaussianRegimeModel,
  bars: MarketBar[],
  t: number,
): { regime: RegimeId; probs: RegimeProbs; features: FeatureVector } | null {
  const features = extractFeaturesAt(bars, t)
  if (!features) return null
  const { regime, probs } = classifyFeatures(model, features)
  return { regime, probs, features }
}
