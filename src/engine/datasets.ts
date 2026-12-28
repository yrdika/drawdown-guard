import { gaussian, mulberry32 } from './prng'
import { cholesky, matVec, nearestCorrelation } from './stats'
import type { AssetId, Dataset, MarketBar, Weights } from './types'
import { ASSETS, emptyWeights } from './types'

export const DATASET_SEEDS = {
  multiRegime: 20182025,
  rateShock: 20222023,
  whipsaw: 424242,
} as const

interface PhaseSpec {
  name: string
  days: number
  /** Annualized drift by asset. */
  muAnn: Weights
  /** Annualized volatility by asset. */
  volAnn: Weights
  corr: number[][]
}

function corrMatrix(eqBond: number, eqGold: number, eqCmdty: number, bondGold: number): number[][] {
  const c = [
    [1, eqBond, eqGold, eqCmdty, 0],
    [eqBond, 1, bondGold, 0.05, 0],
    [eqGold, bondGold, 1, 0.25, 0],
    [eqCmdty, 0.05, 0.25, 1, 0],
    [0, 0, 0, 0, 1],
  ]
  return nearestCorrelation(c)
}

function tradingDates(startIso: string, n: number): string[] {
  const dates: string[] = []
  const d = new Date(`${startIso}T00:00:00Z`)
  while (dates.length < n) {
    const dow = d.getUTCDay()
    if (dow !== 0 && dow !== 6) dates.push(d.toISOString().slice(0, 10))
    d.setUTCDate(d.getUTCDate() + 1)
  }
  return dates
}

function generateFromPhases(seed: number, startIso: string, phases: PhaseSpec[]): MarketBar[] {
  const rng = mulberry32(seed)
  const totalDays = phases.reduce((s, p) => s + p.days, 0)
  const dates = tradingDates(startIso, totalDays)
  const bars: MarketBar[] = []
  const prices = emptyWeights()
  for (const a of ASSETS) prices[a] = 100

  let day = 0
  for (const phase of phases) {
    const L = cholesky(phase.corr)
    const muD = ASSETS.map((a) => phase.muAnn[a] / 252)
    const volD = ASSETS.map((a) => phase.volAnn[a] / Math.sqrt(252))
    for (let i = 0; i < phase.days; i++) {
      const z = ASSETS.map(() => gaussian(rng))
      const eps = matVec(L, z)
      const returns = emptyWeights()
      ASSETS.forEach((asset, idx) => {
        const r = muD[idx]! + volD[idx]! * eps[idx]!
        returns[asset] = r
        prices[asset] = prices[asset] * (1 + r)
      })
      bars.push({
        date: dates[day]!,
        returns: { ...returns },
        prices: { ...prices },
        truePhase: phase.name,
      })
      day += 1
    }
  }
  return bars
}

function w(eq: number, bond: number, gold: number, cmdty: number, cash: number): Weights {
  return { EQ: eq, BOND: bond, GOLD: gold, CMDTY: cmdty, CASH: cash }
}

/**
 * Multi-regime cycle, 1,760 trading days.
 * In-sample (first 40%) includes calm, crash, recovery, and a mild inflation patch
 * so the Gaussian classifier can fit all three regimes without seeing OOS data.
 * Out-of-sample contains a second crash and late-cycle volatility.
 */
export function buildMultiRegimeDataset(): Dataset {
  const phases: PhaseSpec[] = [
    {
      name: 'calm-bull',
      days: 405,
      muAnn: w(0.12, 0.03, 0.04, 0.03, 0.02),
      volAnn: w(0.13, 0.05, 0.13, 0.15, 0.004),
      corr: corrMatrix(-0.28, 0.05, 0.22, 0.08),
    },
    {
      name: 'pre-crash-grind',
      days: 15,
      muAnn: w(-0.18, 0.04, 0.08, -0.08, 0.02),
      volAnn: w(0.2, 0.07, 0.16, 0.2, 0.006),
      corr: corrMatrix(-0.18, 0.02, 0.25, 0.08),
    },
    {
      name: 'liquidity-crash',
      days: 48,
      muAnn: w(-0.95, 0.1, 0.18, -0.45, 0.02),
      volAnn: w(0.48, 0.11, 0.24, 0.32, 0.008),
      corr: corrMatrix(-0.15, -0.05, 0.35, 0.1),
    },
    {
      name: 'recovery',
      days: 160,
      muAnn: w(0.24, 0.02, 0.05, 0.14, 0.015),
      volAnn: w(0.18, 0.06, 0.14, 0.18, 0.005),
      corr: corrMatrix(-0.2, 0.04, 0.25, 0.06),
    },
    {
      name: 'mild-inflation',
      days: 76,
      muAnn: w(0.02, -0.04, 0.1, 0.12, 0.03),
      volAnn: w(0.17, 0.09, 0.16, 0.18, 0.005),
      corr: corrMatrix(0.35, 0.1, 0.3, 0.15),
    },
    {
      name: 'oos-calm',
      days: 200,
      muAnn: w(0.09, 0.025, 0.03, 0.02, 0.025),
      volAnn: w(0.14, 0.055, 0.13, 0.15, 0.004),
      corr: corrMatrix(-0.22, 0.02, 0.2, 0.05),
    },
    {
      name: 'oos-expansion',
      days: 280,
      muAnn: w(0.11, 0.02, 0.035, 0.03, 0.03),
      volAnn: w(0.145, 0.05, 0.135, 0.155, 0.004),
      corr: corrMatrix(-0.25, 0.03, 0.22, 0.07),
    },
    {
      name: 'rate-shock-stagflation',
      days: 150,
      muAnn: w(-0.14, -0.12, 0.14, 0.16, 0.045),
      volAnn: w(0.21, 0.13, 0.18, 0.2, 0.006),
      corr: corrMatrix(0.58, 0.12, 0.28, 0.18),
    },
    {
      name: 'oos-recovery',
      days: 180,
      muAnn: w(0.16, 0.03, 0.04, 0.06, 0.035),
      volAnn: w(0.16, 0.07, 0.14, 0.17, 0.005),
      corr: corrMatrix(-0.1, 0.05, 0.22, 0.08),
    },
    {
      name: 'late-cycle-vol',
      days: 246,
      muAnn: w(0.03, 0.01, 0.06, 0.02, 0.03),
      volAnn: w(0.23, 0.08, 0.16, 0.2, 0.005),
      corr: corrMatrix(0.12, 0.08, 0.25, 0.1),
    },
  ]
  // 420+48+160+76 = 704 = 40% of 1,760. Calibration sees calm, crash, recovery, and inflation.
  const bars = generateFromPhases(DATASET_SEEDS.multiRegime, '2018-01-02', phases)
  return {
    id: 'multi-regime',
    name: 'Multi-Regime Market Cycle (2018–2025)',
    shortName: 'Multi-Regime Cycle',
    description:
      'Deterministic synthetic path with calm bull growth, a liquidity crash, recovery, rate-shock stagflation, and late-cycle volatility. Seed 20182025.',
    seed: DATASET_SEEDS.multiRegime,
    source: 'synthetic',
    bars,
  }
}

/**
 * Rate-shock / stagflation stress, 750 trading days.
 * Equities and bonds sell off together; gold, commodities, and cash are the buffers.
 */
export function buildRateShockDataset(): Dataset {
  const phases: PhaseSpec[] = [
    {
      name: 'pre-shock-calm',
      days: 180,
      muAnn: w(0.1, 0.03, 0.03, 0.02, 0.02),
      volAnn: w(0.14, 0.05, 0.13, 0.15, 0.004),
      corr: corrMatrix(-0.3, 0.04, 0.2, 0.06),
    },
    {
      name: 'early-inflation',
      days: 70,
      muAnn: w(0.01, -0.05, 0.1, 0.12, 0.03),
      volAnn: w(0.17, 0.09, 0.16, 0.18, 0.005),
      corr: corrMatrix(0.32, 0.1, 0.28, 0.14),
    },
    {
      name: 'mini-vol-spike',
      days: 50,
      muAnn: w(-0.35, 0.04, 0.12, -0.1, 0.025),
      volAnn: w(0.36, 0.1, 0.2, 0.26, 0.007),
      corr: corrMatrix(-0.05, 0.0, 0.3, 0.1),
    },
    {
      name: 'stagflation-selloff',
      days: 220,
      muAnn: w(-0.16, -0.14, 0.15, 0.18, 0.05),
      volAnn: w(0.22, 0.14, 0.18, 0.21, 0.006),
      corr: corrMatrix(0.62, 0.15, 0.3, 0.2),
    },
    {
      name: 'uneasy-stabilization',
      days: 230,
      muAnn: w(0.04, -0.02, 0.08, 0.07, 0.045),
      volAnn: w(0.18, 0.1, 0.16, 0.18, 0.005),
      corr: corrMatrix(0.4, 0.1, 0.25, 0.12),
    },
  ]
  const bars = generateFromPhases(DATASET_SEEDS.rateShock, '2021-01-04', phases)
  return {
    id: 'rate-shock',
    name: 'Rate-Shock & Stagflation Stress',
    shortName: 'Rate-Shock Stress',
    description:
      'Simultaneous equity and bond drawdown with persistently positive equity-bond correlation. Seed 20222023.',
    seed: DATASET_SEEDS.rateShock,
    source: 'synthetic',
    bars,
  }
}

/**
 * Whipsaw sideways chop, 750 trading days.
 * Frequent false volatility spikes reverse within days. Regime switching pays
 * turnover and costs while a static 60/40 book rides through the noise.
 */
export function buildWhipsawDataset(): Dataset {
  const rng = mulberry32(DATASET_SEEDS.whipsaw)
  const n = 750
  const dates = tradingDates('2019-01-02', n)
  const bars: MarketBar[] = []
  const prices = emptyWeights()
  for (const a of ASSETS) prices[a] = 100

  const calmCorr = cholesky(corrMatrix(-0.18, 0.05, 0.18, 0.05))
  const spikeCorr = cholesky(corrMatrix(-0.05, 0.0, 0.3, 0.08))

  let spikeLeft = 0
  let spikeSign = -1
  let cooldown = 12

  for (let t = 0; t < n; t++) {
    if (spikeLeft <= 0 && cooldown <= 0 && rng() < 0.085) {
      spikeLeft = 4 + Math.floor(rng() * 4)
      spikeSign = rng() < 0.55 ? -1 : 1
    }

    const inSpike = spikeLeft > 0
    const L = inSpike ? spikeCorr : calmCorr
    const z = ASSETS.map(() => gaussian(rng))
    const eps = matVec(L, z)

    let eqMu = 0.00005
    let eqVol = 0.11 / Math.sqrt(252)
    let phase = 'sideways-chop'
    if (inSpike) {
      // First half of the spike moves hard; second half reverses most of the move.
      const reversing = spikeLeft <= 2
      eqMu = reversing ? -spikeSign * 0.012 : spikeSign * 0.014
      eqVol = 0.28 / Math.sqrt(252)
      phase = reversing ? 'false-spike-reversal' : 'false-vol-spike'
      spikeLeft -= 1
      if (spikeLeft === 0) cooldown = 8 + Math.floor(rng() * 10)
    } else {
      cooldown -= 1
    }

    const muAnn = w(eqMu * 252, 0.018, 0.02, 0.015, 0.022)
    const volAnn = w(eqVol * Math.sqrt(252), 0.045, 0.12, 0.14, 0.004)
    const returns = emptyWeights()
    ASSETS.forEach((asset, idx) => {
      const r = muAnn[asset] / 252 + (volAnn[asset] / Math.sqrt(252)) * eps[idx]!
      returns[asset] = r
      prices[asset] = prices[asset] * (1 + r)
    })
    bars.push({
      date: dates[t]!,
      returns: { ...returns },
      prices: { ...prices },
      truePhase: phase,
    })
  }

  return {
    id: 'whipsaw',
    name: 'Whipsaw Sideways Chop (Intentional Failure Case)',
    shortName: 'Whipsaw Chop',
    description:
      'Sideways market with false volatility spikes and rapid reversals. Regime switching incurs fee drag. Seed 424242.',
    seed: DATASET_SEEDS.whipsaw,
    source: 'synthetic',
    bars,
  }
}

export function builtinDatasets(): Dataset[] {
  return [buildMultiRegimeDataset(), buildRateShockDataset(), buildWhipsawDataset()]
}

export function datasetById(id: string): Dataset {
  const found = builtinDatasets().find((d) => d.id === id)
  if (!found) throw new Error(`Unknown dataset: ${id}`)
  return found
}

export function barsToReturnMatrix(bars: MarketBar[]): number[][] {
  return bars.map((bar) => ASSETS.map((a) => bar.returns[a]))
}

export function assetSeries(bars: MarketBar[], asset: AssetId): number[] {
  return bars.map((bar) => bar.returns[asset])
}
