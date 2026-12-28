import {
  ALL_EQUITY,
  CLASSIC_6040,
  EQUAL_WEIGHT,
  costRate,
  driftWeights,
  shouldRebalance,
  targetDrawdownGuardWeights,
  turnoverTwoWay,
} from './allocator'
import { classifyAt } from './classifier'
import { trailingCovariance } from './features'
import { computeMetrics, sliceDays } from './metrics'
import type {
  BacktestConfig,
  Dataset,
  DayRecord,
  GaussianRegimeModel,
  RegimeId,
  RegimeProbs,
  StrategyId,
  StrategyResult,
  Weights,
} from './types'
import { STRATEGY_NAMES, cloneWeights } from './types'

interface Policy {
  id: StrategyId
  initial: Weights
  buyAndHold: boolean
  targetAt: (
    t: number,
    bars: Dataset['bars'],
    model: GaussianRegimeModel,
  ) => { target: Weights; regime: RegimeId | null; probs: RegimeProbs | null; features: DayRecord['features'] }
}

function staticPolicy(id: StrategyId, weights: Weights, buyAndHold: boolean): Policy {
  return {
    id,
    initial: weights,
    buyAndHold,
    targetAt: () => ({
      target: cloneWeights(weights),
      regime: null,
      probs: null,
      features: null,
    }),
  }
}

function drawdownGuardPolicy(config: BacktestConfig): Policy {
  return {
    id: 'drawdownGuard',
    initial: CLASSIC_6040,
    buyAndHold: false,
    targetAt: (t, bars, model) => {
      const classified = classifyAt(model, bars, t)
      if (!classified) {
        return {
          target: cloneWeights(CLASSIC_6040),
          regime: null,
          probs: null,
          features: null,
        }
      }
      const cov = trailingCovariance(bars, t, 60)
      return {
        target: targetDrawdownGuardWeights(classified.probs, cov, config),
        regime: classified.regime,
        probs: classified.probs,
        features: classified.features,
      }
    },
  }
}

function runPolicy(
  dataset: Dataset,
  model: GaussianRegimeModel,
  config: BacktestConfig,
  policy: Policy,
  splitIndex: number,
): StrategyResult {
  const bars = dataset.bars
  const n = bars.length
  const days: DayRecord[] = []
  let equity = config.initialCapital
  let peak = equity
  let held = cloneWeights(policy.initial)
  const fee = costRate(config)

  // Inception: allocate at the close before day 0 using no market observations.
  const inceptionTurnover = turnoverTwoWay(
    { EQ: 0, BOND: 0, GOLD: 0, CMDTY: 0, CASH: 1 },
    held,
  )
  const inceptionCost = inceptionTurnover * fee

  for (let t = 0; t < n; t++) {
    let target = cloneWeights(held)
    let regime: RegimeId | null = null
    let probs: RegimeProbs | null = null
    let features: DayRecord['features'] = null
    let rebalanced = false
    let turnover = 0
    let costDrag = 0

    if (t === 0) {
      turnover = inceptionTurnover
      costDrag = inceptionCost
      rebalanced = true
      target = cloneWeights(held)
    } else {
      const drifted = driftWeights(held, bars[t - 1]!.returns)
      held = drifted
      const decision = policy.targetAt(t, bars, model)
      target = decision.target
      regime = decision.regime
      probs = decision.probs
      features = decision.features

      if (!policy.buyAndHold && shouldRebalance(held, target, config.rebalanceBandPct)) {
        turnover = turnoverTwoWay(held, target)
        costDrag = turnover * fee
        held = cloneWeights(target)
        rebalanced = true
      } else {
        target = cloneWeights(held)
      }
    }

    const r = bars[t]!.returns
    const gross =
      held.EQ * r.EQ + held.BOND * r.BOND + held.GOLD * r.GOLD + held.CMDTY * r.CMDTY + held.CASH * r.CASH
    const net = (1 - costDrag) * (1 + gross) - 1
    equity = equity * (1 + net)
    if (equity > peak) peak = equity
    const drawdown = equity / peak - 1

    days.push({
      date: bars[t]!.date,
      index: t,
      features,
      regime,
      probs,
      weights: cloneWeights(held),
      targetWeights: cloneWeights(target),
      grossReturn: gross,
      netReturn: net,
      costDrag,
      turnover,
      rebalanced,
      equity,
      drawdown,
    })
  }

  const cash = bars.map((b) => b.returns.CASH)
  const inSampleDays = sliceDays(days, 0, splitIndex)
  const oosDays = sliceDays(days, splitIndex, n)
  const cashIS = cash.slice(0, splitIndex)
  const cashOOS = cash.slice(splitIndex)

  return {
    id: policy.id,
    name: STRATEGY_NAMES[policy.id],
    days,
    equity: days.map((d) => d.equity),
    full: computeMetrics(days, cash, config.initialCapital),
    inSample: computeMetrics(inSampleDays, cashIS, config.initialCapital),
    outOfSample: computeMetrics(oosDays, cashOOS, config.initialCapital),
  }
}

export function runAllStrategies(
  dataset: Dataset,
  model: GaussianRegimeModel,
  config: BacktestConfig,
  splitIndex: number,
): Record<StrategyId, StrategyResult> {
  return {
    drawdownGuard: runPolicy(dataset, model, config, drawdownGuardPolicy(config), splitIndex),
    classic6040: runPolicy(dataset, model, config, staticPolicy('classic6040', CLASSIC_6040, false), splitIndex),
    equalWeight: runPolicy(dataset, model, config, staticPolicy('equalWeight', EQUAL_WEIGHT, false), splitIndex),
    allEquity: runPolicy(dataset, model, config, staticPolicy('allEquity', ALL_EQUITY, true), splitIndex),
  }
}

export function splitIndexFor(n: number): number {
  return Math.floor(n * 0.4)
}
