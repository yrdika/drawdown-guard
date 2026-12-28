import type { LabResult, PerformanceMetrics, StrategyId } from '../engine/types'
import { STRATEGY_IDS, STRATEGY_NAMES } from '../engine/types'
import { num, pct, usd } from '../lib/format'

interface Props {
  lab: LabResult
}

function Cell({ m, k }: { m: PerformanceMetrics; k: keyof PerformanceMetrics }) {
  const v = m[k]
  if (typeof v !== 'number') return <td className="px-2 py-2 font-mono text-xs">{String(v)}</td>
  if (
    k === 'cagr' ||
    k === 'annVol' ||
    k === 'maxDrawdown' ||
    k === 'annTurnover' ||
    k === 'totalCostDragPct' ||
    k === 'histVar95' ||
    k === 'histCvar95' ||
    k === 'totalReturn'
  ) {
    return <td className="px-2 py-2 text-right font-mono text-xs">{pct(v)}</td>
  }
  if (k === 'totalCostDragDollars' || k === 'finalEquity') {
    return <td className="px-2 py-2 text-right font-mono text-xs">{usd(v)}</td>
  }
  return <td className="px-2 py-2 text-right font-mono text-xs">{num(v)}</td>
}

const COLS: { key: keyof PerformanceMetrics; label: string }[] = [
  { key: 'cagr', label: 'CAGR' },
  { key: 'annVol', label: 'Vol' },
  { key: 'sharpe', label: 'Sharpe' },
  { key: 'sortino', label: 'Sortino' },
  { key: 'maxDrawdown', label: 'Max DD' },
  { key: 'calmar', label: 'Calmar' },
  { key: 'annTurnover', label: 'Turnover' },
  { key: 'totalCostDragPct', label: 'Cost Drag' },
  { key: 'histVar95', label: 'VaR 95' },
  { key: 'histCvar95', label: 'CVaR 95' },
]

function Table({
  title,
  pick,
  lab,
}: {
  title: string
  pick: (id: StrategyId) => PerformanceMetrics
  lab: LabResult
}) {
  return (
    <div className="overflow-x-auto rounded-xl border border-line bg-panel">
      <div className="border-b border-line px-4 py-3 text-sm font-semibold">{title}</div>
      <table className="min-w-full text-left">
        <thead className="text-[11px] uppercase tracking-wide text-mute">
          <tr>
            <th className="px-3 py-2">Strategy</th>
            {COLS.map((c) => (
              <th key={c.key} className="px-2 py-2 text-right">
                {c.label}
              </th>
            ))}
          </tr>
        </thead>
        <tbody>
          {STRATEGY_IDS.map((id) => (
            <tr key={id} className="border-t border-line/70">
              <td className="px-3 py-2 text-xs font-medium text-mist">{STRATEGY_NAMES[id]}</td>
              {COLS.map((c) => (
                <Cell key={c.key} m={pick(id)} k={c.key} />
              ))}
            </tr>
          ))}
        </tbody>
      </table>
      <div className="px-4 py-2 text-[11px] text-mute">
        Window {pick('drawdownGuard').startDate} → {pick('drawdownGuard').endDate} · {pick('drawdownGuard').days}{' '}
        days · identical costs {lab.config.transactionCostBps} + {lab.config.slippageBps} bps
      </div>
    </div>
  )
}

export function ComparisonTable({ lab }: Props) {
  return (
    <section className="space-y-3" id="baseline-table">
      <h2 className="text-sm font-semibold tracking-wide">In-Sample vs Out-of-Sample Comparison</h2>
      <Table title="Calibration / In-Sample (first 40%)" pick={(id) => lab.strategies[id].inSample} lab={lab} />
      <Table title="Walk-Forward Out-of-Sample (final 60%)" pick={(id) => lab.strategies[id].outOfSample} lab={lab} />
    </section>
  )
}
