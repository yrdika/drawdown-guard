import type { LabResult } from '../engine/types'
import { REGIME_LABELS } from '../engine/types'
import { num, pct, usd } from '../lib/format'

interface Props {
  lab: LabResult
}

function Kpi({
  label,
  dg,
  classic,
  hint,
  betterWhenLower,
}: {
  label: string
  dg: string
  classic: string
  hint: string
  betterWhenLower?: boolean
}) {
  return (
    <div className="rounded-xl border border-line bg-panel p-4">
      <div className="text-xs uppercase tracking-[0.14em] text-mute">{label}</div>
      <div className="mt-2 font-mono text-2xl text-emerald">{dg}</div>
      <div className="mt-1 text-xs text-mute">
        60/40 Classic: <span className="font-mono text-mist">{classic}</span>
      </div>
      <div className="mt-2 text-[11px] leading-snug text-mute">
        {hint}
        {betterWhenLower ? ' Lower is better for this risk figure.' : ''}
      </div>
    </div>
  )
}

export function KpiStrip({ lab }: Props) {
  const dg = lab.strategies.drawdownGuard.outOfSample
  const c = lab.strategies.classic6040.outOfSample
  const regime = lab.activeRegime ? REGIME_LABELS[lab.activeRegime] : 'Warm-up'
  return (
    <section className="grid gap-3 sm:grid-cols-2 xl:grid-cols-5">
      <Kpi
        label="OOS Max Drawdown"
        dg={pct(dg.maxDrawdown)}
        classic={pct(c.maxDrawdown)}
        hint="Peak-to-trough loss on the out-of-sample equity curve."
        betterWhenLower
      />
      <Kpi
        label="OOS Sharpe"
        dg={num(dg.sharpe)}
        classic={num(c.sharpe)}
        hint="Excess return over cash, annualized, after costs."
      />
      <Kpi
        label="OOS Cost Drag"
        dg={pct(dg.totalCostDragPct)}
        classic={pct(c.totalCostDragPct)}
        hint={`Sum of daily cost deductions. Dollar drag ${usd(dg.totalCostDragDollars)}.`}
        betterWhenLower
      />
      <Kpi
        label="OOS 95% CVaR"
        dg={pct(dg.histCvar95)}
        classic={pct(c.histCvar95)}
        hint="Historical daily CVaR on out-of-sample net returns. Monte Carlo CVaR is in the tail-risk panel."
        betterWhenLower
      />
      <div className="rounded-xl border border-line bg-panel p-4">
        <div className="text-xs uppercase tracking-[0.14em] text-mute">Active Regime</div>
        <div className="mt-2 text-xl font-semibold text-amber">{regime}</div>
        <div className="mt-2 space-y-1 font-mono text-xs text-mute">
          <div>Calm {pct(lab.activeProbs?.calm ?? 0, 1)}</div>
          <div>Inflation {pct(lab.activeProbs?.inflation ?? 0, 1)}</div>
          <div>Crisis {pct(lab.activeProbs?.crisis ?? 0, 1)}</div>
        </div>
      </div>
    </section>
  )
}
