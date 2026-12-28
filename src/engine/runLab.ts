import { runAllStrategies, splitIndexFor } from './backtest'
import { fitRegimeModel } from './classifier'
import { diagnoseFailures } from './failure'
import { runMonteCarlo } from './montecarlo'
import { runStressTests } from './stress'
import type { BacktestConfig, Dataset, LabResult } from './types'
import { DEFAULT_CONFIG } from './types'

export function runLab(dataset: Dataset, config: BacktestConfig = DEFAULT_CONFIG): LabResult {
  const n = dataset.bars.length
  const splitIndex = splitIndexFor(n)
  const model = fitRegimeModel(dataset.bars, splitIndex)
  const strategies = runAllStrategies(dataset, model, config, splitIndex)
  const dg = strategies.drawdownGuard
  const oosReturns = dg.days.filter((d) => d.index >= splitIndex).map((d) => d.netReturn)
  const monteCarlo = runMonteCarlo(oosReturns, { paths: 1000, horizonDays: 252, seed: 1000 })
  const last = dg.days[dg.days.length - 1]
  const stress = runStressTests(last, last?.equity ?? config.initialCapital)
  const failure = diagnoseFailures(dataset, dg, strategies.classic6040)
  return {
    dataset,
    config,
    splitIndex,
    splitDate: dataset.bars[splitIndex]?.date ?? dataset.bars[n - 1]!.date,
    model,
    strategies,
    monteCarlo,
    stress,
    failure,
    activeRegime: last?.regime ?? null,
    activeProbs: last?.probs ?? null,
  }
}
