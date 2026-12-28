import type { LabResult, PerformanceMetrics, StrategyId } from './types'
import { REGIME_LABELS, STRATEGY_IDS, STRATEGY_NAMES } from './types'

function pct(x: number, digits = 2): string {
  return `${(x * 100).toFixed(digits)}%`
}

function num(x: number, digits = 2): string {
  return x.toFixed(digits)
}

function metricRow(name: string, m: PerformanceMetrics): string {
  return `| ${name} | ${pct(m.cagr)} | ${pct(m.annVol)} | ${num(m.sharpe)} | ${num(m.sortino)} | ${pct(m.maxDrawdown)} | ${num(m.calmar)} | ${pct(m.annTurnover)} | ${pct(m.totalCostDragPct)} | ${pct(m.histVar95)} | ${pct(m.histCvar95)} |`
}

export function buildMarkdownReport(lab: LabResult): string {
  const { dataset, config, splitIndex, splitDate } = lab
  const lines: string[] = []
  lines.push('# DrawdownGuard Evaluation Report')
  lines.push('')
  lines.push('Educational risk analysis only. Not personalized investment advice. No return guarantees.')
  lines.push('')
  lines.push(`- Dataset: ${dataset.name}`)
  lines.push(`- Source: ${dataset.source}${dataset.source === 'synthetic' ? ` (seed ${dataset.seed})` : ''}`)
  lines.push(`- Observations: ${dataset.bars.length} trading days`)
  lines.push(`- Walk-forward split: in-sample first 40% (${splitIndex} days), out-of-sample from ${splitDate}`)
  lines.push(
    `- Costs: transaction ${config.transactionCostBps} bps, slippage ${config.slippageBps} bps, rebalance band ${config.rebalanceBandPct}%, vol target ${config.volTargetPct}%`,
  )
  lines.push(`- Initial capital: $${config.initialCapital.toLocaleString('en-US')}`)
  lines.push('')
  lines.push('## Out-of-Sample Metrics')
  lines.push('')
  lines.push(
    '| Strategy | CAGR | Ann. Vol | Sharpe | Sortino | Max DD | Calmar | Ann. Turnover | Cost Drag | Hist VaR 95 | Hist CVaR 95 |',
  )
  lines.push('| --- | --- | --- | --- | --- | --- | --- | --- | --- | --- | --- |')
  for (const id of STRATEGY_IDS) {
    lines.push(metricRow(STRATEGY_NAMES[id], lab.strategies[id].outOfSample))
  }
  lines.push('')
  lines.push('## In-Sample Metrics')
  lines.push('')
  lines.push(
    '| Strategy | CAGR | Ann. Vol | Sharpe | Sortino | Max DD | Calmar | Ann. Turnover | Cost Drag | Hist VaR 95 | Hist CVaR 95 |',
  )
  lines.push('| --- | --- | --- | --- | --- | --- | --- | --- | --- | --- | --- |')
  for (const id of STRATEGY_IDS) {
    lines.push(metricRow(STRATEGY_NAMES[id], lab.strategies[id].inSample))
  }
  lines.push('')
  lines.push('## Monte Carlo Tail Risk (DrawdownGuard, out-of-sample bootstrap)')
  lines.push('')
  lines.push(`- Paths: ${lab.monteCarlo.paths}`)
  lines.push(`- Horizon: ${lab.monteCarlo.horizonDays} trading days`)
  lines.push(`- Seed: ${lab.monteCarlo.seed}`)
  lines.push(`- 95% VaR: ${pct(lab.monteCarlo.var95)}`)
  lines.push(`- 95% CVaR: ${pct(lab.monteCarlo.cvar95)}`)
  lines.push(`- Median terminal return: ${pct(lab.monteCarlo.medianTerminal)}`)
  lines.push('')
  lines.push('## Stress Tests (applied to ending DrawdownGuard weights)')
  lines.push('')
  for (const s of lab.stress) {
    lines.push(`- ${s.name}: portfolio shock ${pct(s.portfolioShock)} → equity $${s.shockedEquity.toFixed(0)}`)
  }
  lines.push('')
  lines.push('## Active Regime')
  lines.push('')
  lines.push(
    lab.activeRegime
      ? `${REGIME_LABELS[lab.activeRegime]} (calm ${pct(lab.activeProbs?.calm ?? 0, 1)}, inflation ${pct(lab.activeProbs?.inflation ?? 0, 1)}, crisis ${pct(lab.activeProbs?.crisis ?? 0, 1)})`
      : 'Warm-up window; classifier inactive.',
  )
  lines.push('')
  lines.push('## Where This Model Fails')
  lines.push('')
  lines.push(`- Regime lag: ${lab.failure.lagNote}`)
  lines.push(
    `- DrawdownGuard OOS CAGR ${pct(lab.failure.dgOosCagr)} vs 60/40 ${pct(lab.failure.classicOosCagr)}. Underperforms classic: ${lab.failure.dgUnderperformsClassic ? 'yes' : 'no'}.`,
  )
  lines.push(
    `- OOS annualized turnover ${pct(lab.failure.whipsawTurnover)}; OOS cost drag ${pct(lab.failure.whipsawCostDragPct)}.`,
  )
  lines.push(`- Correlation breakdown: ${lab.failure.corrBreakdownNote}`)
  lines.push('')
  lines.push('## Verification Checklist')
  lines.push('')
  lines.push('- Confirm the dataset, seed, and walk-forward split.')
  lines.push('- Confirm transaction cost, slippage, rebalance band, and vol target.')
  lines.push('- Inspect whether equity-bond correlation is negative in the evaluation window.')
  lines.push('- Treat regime labels as delayed statistical summaries, not forecasts.')
  lines.push('- Do not use this report as personalized investment advice.')
  lines.push('')
  return lines.join('\n')
}

export function buildBacktestCsv(lab: LabResult): string {
  const header = [
    'date',
    'split',
    'regime',
    'p_calm',
    'p_inflation',
    'p_crisis',
    'w_eq',
    'w_bond',
    'w_gold',
    'w_cmdty',
    'w_cash',
    'dg_net',
    'dg_equity',
    'dg_drawdown',
    'c6040_net',
    'c6040_equity',
    'ew_net',
    'ew_equity',
    'eq_net',
    'eq_equity',
    'turnover',
    'cost_drag',
  ]
  const rows = [header.join(',')]
  const n = lab.dataset.bars.length
  for (let t = 0; t < n; t++) {
    const dg = lab.strategies.drawdownGuard.days[t]!
    const c = lab.strategies.classic6040.days[t]!
    const e = lab.strategies.equalWeight.days[t]!
    const a = lab.strategies.allEquity.days[t]!
    rows.push(
      [
        dg.date,
        t < lab.splitIndex ? 'in_sample' : 'out_of_sample',
        dg.regime ?? '',
        dg.probs?.calm ?? '',
        dg.probs?.inflation ?? '',
        dg.probs?.crisis ?? '',
        dg.weights.EQ,
        dg.weights.BOND,
        dg.weights.GOLD,
        dg.weights.CMDTY,
        dg.weights.CASH,
        dg.netReturn,
        dg.equity,
        dg.drawdown,
        c.netReturn,
        c.equity,
        e.netReturn,
        e.equity,
        a.netReturn,
        a.equity,
        dg.turnover,
        dg.costDrag,
      ].join(','),
    )
  }
  return rows.join('\n')
}

export function downloadText(filename: string, content: string, mime: string): void {
  const blob = new Blob([content], { type: mime })
  const url = URL.createObjectURL(blob)
  const a = document.createElement('a')
  a.href = url
  a.download = filename
  a.click()
  URL.revokeObjectURL(url)
}

export type { StrategyId }
