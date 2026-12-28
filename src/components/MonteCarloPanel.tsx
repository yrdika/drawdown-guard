import { Bar, BarChart, CartesianGrid, ResponsiveContainer, Tooltip, XAxis, YAxis } from 'recharts'
import type { LabResult } from '../engine/types'
import { pct, usd } from '../lib/format'

interface Props {
  lab: LabResult
}

export function MonteCarloPanel({ lab }: Props) {
  const hist = lab.monteCarlo.histogram.map((b) => ({
    label: pct((b.binStart + b.binEnd) / 2, 1),
    count: b.count,
  }))
  const dg = lab.strategies.drawdownGuard.outOfSample

  return (
    <section className="grid gap-4 lg:grid-cols-2" id="monte-carlo">
      <div className="rounded-xl border border-line bg-panel p-4">
        <h2 className="text-sm font-semibold">Monte Carlo Tail-Risk Distribution</h2>
        <p className="mt-1 text-xs text-mute">
          {lab.monteCarlo.paths} seeded bootstrap paths, {lab.monteCarlo.horizonDays}-day horizon, seed{' '}
          {lab.monteCarlo.seed}. Terminal returns of DrawdownGuard out-of-sample daily P&amp;L.
        </p>
        <div className="mt-3 grid grid-cols-2 gap-2 text-xs sm:grid-cols-4">
          <div className="rounded-lg bg-panel-2 p-2">
            <div className="text-mute">Hist VaR 95</div>
            <div className="font-mono text-crimson">{pct(dg.histVar95)}</div>
          </div>
          <div className="rounded-lg bg-panel-2 p-2">
            <div className="text-mute">Hist CVaR 95</div>
            <div className="font-mono text-crimson">{pct(dg.histCvar95)}</div>
          </div>
          <div className="rounded-lg bg-panel-2 p-2">
            <div className="text-mute">MC VaR 95</div>
            <div className="font-mono text-amber">{pct(lab.monteCarlo.var95)}</div>
          </div>
          <div className="rounded-lg bg-panel-2 p-2">
            <div className="text-mute">MC CVaR 95</div>
            <div className="font-mono text-amber">{pct(lab.monteCarlo.cvar95)}</div>
          </div>
        </div>
        <div className="mt-3 h-[220px]">
          <ResponsiveContainer width="100%" height="100%">
            <BarChart data={hist}>
              <CartesianGrid stroke="#24384d" strokeDasharray="3 3" />
              <XAxis dataKey="label" tick={{ fill: '#8aa0b8', fontSize: 10 }} interval={3} />
              <YAxis tick={{ fill: '#8aa0b8', fontSize: 11 }} />
              <Tooltip contentStyle={{ background: '#0e1a27', border: '1px solid #24384d', fontSize: 12 }} />
              <Bar dataKey="count" fill="#34d399" />
            </BarChart>
          </ResponsiveContainer>
        </div>
      </div>

      <div className="rounded-xl border border-line bg-panel p-4">
        <h2 className="text-sm font-semibold">Stress-Test Panel</h2>
        <p className="mt-1 text-xs text-mute">
          Instantaneous shocks applied to the ending DrawdownGuard weights. These are scenario marks, not
          forecasts.
        </p>
        <div className="mt-3 space-y-3">
          {lab.stress.map((s) => (
            <div key={s.id} className="rounded-lg border border-line bg-panel-2 p-3">
              <div className="flex items-start justify-between gap-3">
                <div>
                  <div className="text-sm font-medium text-mist">{s.name}</div>
                  <div className="mt-1 text-xs text-mute">{s.description}</div>
                </div>
                <div className="text-right">
                  <div className={`font-mono text-lg ${s.portfolioShock < 0 ? 'text-crimson' : 'text-emerald'}`}>
                    {pct(s.portfolioShock)}
                  </div>
                  <div className="font-mono text-xs text-mute">{usd(s.shockedEquity)}</div>
                </div>
              </div>
            </div>
          ))}
        </div>
      </div>
    </section>
  )
}
