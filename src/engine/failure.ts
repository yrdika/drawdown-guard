import { correlation } from './stats'
import type { Dataset, FailureDiagnostics, StrategyResult } from './types'

function findCrashStart(dataset: Dataset): number | null {
  const bars = dataset.bars
  const labeled = bars.findIndex(
    (b) =>
      b.truePhase === 'pre-crash-grind' ||
      b.truePhase === 'liquidity-crash' ||
      b.truePhase === 'mini-vol-spike' ||
      b.truePhase === 'stagflation-selloff',
  )
  if (labeled >= 0) return labeled
  for (let t = 20; t < bars.length; t++) {
    let window = 1
    for (let k = t - 4; k <= t; k++) window *= 1 + bars[k]!.returns.EQ
    window -= 1
    if (window <= -0.08) return t - 4
  }
  return null
}

export function diagnoseFailures(
  dataset: Dataset,
  dg: StrategyResult,
  classic: StrategyResult,
): FailureDiagnostics {
  const crashStart = findCrashStart(dataset)
  let firstCrisis: number | null = null
  if (crashStart !== null) {
    for (let t = crashStart; t < dg.days.length; t++) {
      if (dg.days[t]!.regime === 'crisis') {
        firstCrisis = t
        break
      }
    }
  }
  const regimeLagDays =
    crashStart !== null && firstCrisis !== null ? Math.max(0, firstCrisis - crashStart) : null

  const lagNote =
    regimeLagDays === null
      ? 'No discrete crash window was identified on this path; rolling 20- and 60-day features still react with a delay.'
      : `Crisis labeling lagged the crash start by ${regimeLagDays} trading day(s). Rolling windows of 20–60 days typically delay recognition by about 1–3 weeks.`

  let corrDays = 0
  let corrSum = 0
  let dgRet = 1
  let clRet = 1
  for (let t = 60; t < dataset.bars.length; t++) {
    const eq: number[] = []
    const bond: number[] = []
    for (let i = t - 60; i < t; i++) {
      eq.push(dataset.bars[i]!.returns.EQ)
      bond.push(dataset.bars[i]!.returns.BOND)
    }
    const corr = correlation(eq, bond)
    const eqCum = eq.reduce((p, r) => p * (1 + r), 1) - 1
    const bondCum = bond.reduce((p, r) => p * (1 + r), 1) - 1
    if (corr >= 0.25 && eqCum < 0 && bondCum < 0) {
      corrDays += 1
      corrSum += corr
      dgRet *= 1 + dg.days[t]!.netReturn
      clRet *= 1 + classic.days[t]!.netReturn
    }
  }

  const corrBreakdownNote =
    corrDays === 0
      ? 'This path did not produce a sustained window of positive equity-bond correlation with joint losses.'
      : `On ${corrDays} days the trailing 60-day equity-bond correlation was at least +0.25 while both assets were down. Diversification that 60/40 relies on was impaired.`

  return {
    regimeLagDays,
    crashStartDate: crashStart !== null ? dataset.bars[crashStart]!.date : null,
    firstCrisisDate: firstCrisis !== null ? dg.days[firstCrisis]!.date : null,
    lagNote,
    whipsawTurnover: dg.outOfSample.annTurnover,
    whipsawCostDragPct: dg.outOfSample.totalCostDragPct,
    dgOosCagr: dg.outOfSample.cagr,
    classicOosCagr: classic.outOfSample.cagr,
    dgUnderperformsClassic: dg.outOfSample.cagr < classic.outOfSample.cagr,
    corrBreakdownDays: corrDays,
    corrBreakdownMeanCorr: corrDays ? corrSum / corrDays : 0,
    corrBreakdownDgReturn: dgRet - 1,
    corrBreakdownClassicReturn: clRet - 1,
    corrBreakdownNote,
  }
}
