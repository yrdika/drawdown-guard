import { describe, expect, it } from 'vitest'
import { costRate, turnoverTwoWay } from './allocator'
import { classifyAt, fitRegimeModel } from './classifier'
import { datasetFromCsv, parseCsv } from './csv'
import { barsToReturnMatrix, buildMultiRegimeDataset, buildRateShockDataset, buildWhipsawDataset } from './datasets'
import { extractFeaturesAt } from './features'
import { computeMetrics, historicalVarCvar, maxDrawdownFromEquity } from './metrics'
import { runMonteCarlo } from './montecarlo'
import { mulberry32 } from './prng'
import { runLab } from './runLab'
import { splitIndexFor } from './backtest'
import type { DayRecord, MarketBar } from './types'
import { DEFAULT_CONFIG } from './types'

function cloneBars(bars: MarketBar[]): MarketBar[] {
  return bars.map((b) => ({
    date: b.date,
    returns: { ...b.returns },
    prices: { ...b.prices },
    truePhase: b.truePhase,
  }))
}

describe('deterministic PRNG and datasets', () => {
  it('mulberry32 is deterministic for a seed', () => {
    const a = mulberry32(42)
    const b = mulberry32(42)
    const seqA = Array.from({ length: 8 }, () => a())
    const seqB = Array.from({ length: 8 }, () => b())
    expect(seqA).toEqual(seqB)
    expect(seqA[0]).not.toEqual(mulberry32(43)())
  })

  it('rebuilds identical synthetic paths from the documented seeds', () => {
    const a = buildMultiRegimeDataset()
    const b = buildMultiRegimeDataset()
    expect(a.bars).toHaveLength(1760)
    expect(b.bars[100]!.returns.EQ).toBe(a.bars[100]!.returns.EQ)
    expect(buildRateShockDataset().bars).toHaveLength(750)
    expect(buildWhipsawDataset().bars).toHaveLength(750)
    expect(buildWhipsawDataset().bars[20]!.returns.BOND).toBe(buildWhipsawDataset().bars[20]!.returns.BOND)
  })
})

describe('zero-lookahead invariant', () => {
  it('features at day t ignore returns on day t and later', () => {
    const ds = buildMultiRegimeDataset()
    const t = 120
    const base = extractFeaturesAt(ds.bars, t)
    const mutated = cloneBars(ds.bars)
    for (let i = t; i < mutated.length; i++) {
      mutated[i]!.returns.EQ = 0.25
      mutated[i]!.returns.BOND = -0.2
    }
    expect(extractFeaturesAt(mutated, t)).toEqual(base)
  })

  it('mutating future returns never changes weights or regime probabilities at day t', () => {
    const ds = buildMultiRegimeDataset()
    const lab = runLab(ds, DEFAULT_CONFIG)
    const t = 900
    const mutatedBars = cloneBars(ds.bars)
    for (let i = t + 1; i < mutatedBars.length; i++) {
      mutatedBars[i]!.returns.EQ *= -1.7
      mutatedBars[i]!.returns.BOND += 0.03
      mutatedBars[i]!.returns.GOLD -= 0.02
    }
    const mutated = runLab({ ...ds, bars: mutatedBars }, DEFAULT_CONFIG)
    const a = lab.strategies.drawdownGuard.days[t]!
    const b = mutated.strategies.drawdownGuard.days[t]!
    expect(b.weights).toEqual(a.weights)
    expect(b.probs).toEqual(a.probs)
    expect(b.regime).toEqual(a.regime)
    expect(b.features).toEqual(a.features)
  })

  it('weights applied on day t are unchanged if only day-t returns are mutated', () => {
    const ds = buildRateShockDataset()
    const lab = runLab(ds, DEFAULT_CONFIG)
    const t = 400
    const mutatedBars = cloneBars(ds.bars)
    mutatedBars[t]!.returns.EQ = 0.15
    mutatedBars[t]!.returns.BOND = -0.11
    const mutated = runLab({ ...ds, bars: mutatedBars }, DEFAULT_CONFIG)
    expect(mutated.strategies.drawdownGuard.days[t]!.weights).toEqual(
      lab.strategies.drawdownGuard.days[t]!.weights,
    )
    expect(mutated.strategies.drawdownGuard.days[t]!.probs).toEqual(lab.strategies.drawdownGuard.days[t]!.probs)
  })
})

describe('transaction cost and slippage drag', () => {
  it('higher costs reduce DrawdownGuard terminal wealth', () => {
    const ds = buildWhipsawDataset()
    const cheap = runLab(ds, { ...DEFAULT_CONFIG, transactionCostBps: 0, slippageBps: 0 })
    const dear = runLab(ds, { ...DEFAULT_CONFIG, transactionCostBps: 25, slippageBps: 15 })
    expect(dear.strategies.drawdownGuard.full.finalEquity).toBeLessThan(
      cheap.strategies.drawdownGuard.full.finalEquity,
    )
    expect(dear.strategies.drawdownGuard.full.totalCostDragPct).toBeGreaterThan(
      cheap.strategies.drawdownGuard.full.totalCostDragPct,
    )
  })

  it('cost rate is the sum of commission and slippage in decimal', () => {
    expect(costRate({ ...DEFAULT_CONFIG, transactionCostBps: 10, slippageBps: 5 })).toBeCloseTo(0.0015)
    expect(
      turnoverTwoWay(
        { EQ: 0.6, BOND: 0.4, GOLD: 0, CMDTY: 0, CASH: 0 },
        { EQ: 0.5, BOND: 0.5, GOLD: 0, CMDTY: 0, CASH: 0 },
      ),
    ).toBeCloseTo(0.2)
  })
})

describe('regime classifier stability', () => {
  it('fits only on the calibration window and returns a probability simplex', () => {
    const ds = buildMultiRegimeDataset()
    const split = splitIndexFor(ds.bars.length)
    const model = fitRegimeModel(ds.bars, split)
    expect(model.calibrationEndIndex).toBe(split)
    expect(model.trainCounts.calm + model.trainCounts.inflation + model.trainCounts.crisis).toBeGreaterThan(50)
    const classified = classifyAt(model, ds.bars, 800)
    expect(classified).not.toBeNull()
    const p = classified!.probs
    expect(p.calm + p.inflation + p.crisis).toBeCloseTo(1, 8)
    const again = classifyAt(model, ds.bars, 800)
    expect(again!.probs).toEqual(p)
  })
})

describe('Sharpe, max drawdown, VaR, and CVaR math', () => {
  it('computes max drawdown on a known equity path', () => {
    expect(maxDrawdownFromEquity([100, 120, 90, 95])).toBeCloseTo(90 / 120 - 1)
  })

  it('computes historical VaR and CVaR as positive losses', () => {
    const returns = [-0.05, -0.04, -0.03, -0.02, -0.01, 0, 0.01, 0.01, 0.02, 0.03]
    const { var95, cvar95 } = historicalVarCvar(returns, 0.2)
    expect(var95).toBeGreaterThan(0)
    expect(cvar95).toBeGreaterThanOrEqual(var95 - 1e-12)
  })

  it('Sharpe is positive for a steadily rising series with modest noise', () => {
    const days: DayRecord[] = []
    let equity = 100
    for (let i = 0; i < 252; i++) {
      const net = 0.0004 + (i % 2 === 0 ? 0.0001 : -0.00005)
      equity *= 1 + net
      days.push({
        date: `2020-01-${String((i % 28) + 1).padStart(2, '0')}`,
        index: i,
        features: null,
        regime: null,
        probs: null,
        weights: { EQ: 1, BOND: 0, GOLD: 0, CMDTY: 0, CASH: 0 },
        targetWeights: { EQ: 1, BOND: 0, GOLD: 0, CMDTY: 0, CASH: 0 },
        grossReturn: net,
        netReturn: net,
        costDrag: 0,
        turnover: 0,
        rebalanced: false,
        equity,
        drawdown: 0,
      })
    }
    const m = computeMetrics(
      days,
      days.map(() => 0),
      100,
    )
    expect(m.sharpe).toBeGreaterThan(0)
    expect(m.cagr).toBeGreaterThan(0)
    expect(m.maxDrawdown).toBeLessThanOrEqual(0)
  })

  it('Monte Carlo is seeded and reports 1,000 paths', () => {
    const rets = Array.from({ length: 300 }, (_, i) => Math.sin(i / 9) * 0.01)
    const a = runMonteCarlo(rets, { paths: 1000, horizonDays: 50, seed: 1000 })
    const b = runMonteCarlo(rets, { paths: 1000, horizonDays: 50, seed: 1000 })
    expect(a.paths).toBe(1000)
    expect(a.var95).toBe(b.var95)
    expect(a.cvar95).toBe(b.cvar95)
    expect(a.terminalReturns).toEqual(b.terminalReturns)
  })
})

describe('CSV parser', () => {
  it('detects return columns and builds a dataset', () => {
    const header = 'Date,EQ,BOND,GOLD,CMDTY,CASH'
    const rows = Array.from({ length: 90 }, (_, i) => {
      const d = `2020-01-${String((i % 28) + 1).padStart(2, '0')}`
      return `${d},0.001,0.0004,0.0002,0.0003,0.00008`
    })
    const text = [header, ...rows].join('\n')
    const parsed = parseCsv(text)
    expect(parsed.detected.EQ).toBe('EQ')
    expect(parsed.detected.mode).toBe('returns')
    const ds = datasetFromCsv(text)
    expect(ds.bars.length).toBe(90)
    expect(ds.bars[10]!.returns.EQ).toBeCloseTo(0.001)
  })

  it('converts price columns into returns', () => {
    const header = 'date,equity,bond,gold,cmdty,cash'
    const rows = Array.from({ length: 90 }, (_, i) => {
      const px = 100 + i
      return `2021-03-${String((i % 28) + 1).padStart(2, '0')},${px},${100 + i * 0.2},${100},${100},${100}`
    })
    const ds = datasetFromCsv([header, ...rows].join('\n'))
    expect(ds.bars.length).toBe(89)
    expect(ds.bars[0]!.returns.EQ).toBeCloseTo(101 / 100 - 1)
  })
})

describe('walk-forward split and fair baselines', () => {
  it('uses a 40/60 split and identical cost settings across strategies', () => {
    const ds = buildMultiRegimeDataset()
    const lab = runLab(ds, DEFAULT_CONFIG)
    expect(lab.splitIndex).toBe(Math.floor(1760 * 0.4))
    expect(lab.strategies.drawdownGuard.inSample.days).toBe(lab.splitIndex)
    expect(lab.strategies.classic6040.outOfSample.days).toBe(1760 - lab.splitIndex)
    expect(lab.strategies.equalWeight.full.days).toBe(1760)
    expect(lab.strategies.allEquity.full.days).toBe(1760)
  })

  it('DrawdownGuard reduces multi-regime OOS max drawdown versus 60/40', () => {
    const lab = runLab(buildMultiRegimeDataset(), DEFAULT_CONFIG)
    expect(lab.strategies.drawdownGuard.outOfSample.maxDrawdown).toBeGreaterThan(
      lab.strategies.classic6040.outOfSample.maxDrawdown,
    )
  })

  it('Whipsaw chop makes DrawdownGuard underperform 60/40 after costs', () => {
    const lab = runLab(buildWhipsawDataset(), DEFAULT_CONFIG)
    expect(lab.strategies.drawdownGuard.outOfSample.cagr).toBeLessThan(
      lab.strategies.classic6040.outOfSample.cagr,
    )
    expect(lab.failure.dgUnderperformsClassic).toBe(true)
  })
})

describe('return matrix helper', () => {
  it('aligns five asset columns', () => {
    const m = barsToReturnMatrix(buildRateShockDataset().bars)
    expect(m[0]).toHaveLength(5)
  })
})
