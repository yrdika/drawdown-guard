import type { LabResult } from '../engine/types'
import { pct } from '../lib/format'

interface Props {
  lab: LabResult
}

export function FailurePanel({ lab }: Props) {
  const f = lab.failure
  const dg = lab.strategies.drawdownGuard.outOfSample
  const c = lab.strategies.classic6040.outOfSample
  const lagWeeks = f.regimeLagDays === null ? null : f.regimeLagDays / 5

  return (
    <section className="rounded-xl border border-crimson/40 bg-panel p-4" id="limitations">
      <h2 className="text-sm font-semibold text-crimson">Where This Model Fails &amp; Limitations</h2>
      <p className="mt-1 text-xs text-mute">
        Live numbers from the current dataset and cost assumptions. A useful risk lab has to show the
        cases where the overlay loses.
      </p>

      <div className="mt-4 grid gap-3 lg:grid-cols-3">
        <article className="rounded-lg border border-line bg-panel-2 p-3">
          <h3 className="text-xs font-semibold uppercase tracking-wide text-amber">Whipsaw drag</h3>
          <p className="mt-2 text-xs leading-relaxed text-mute">
            In choppy sideways markets, false volatility spikes trigger de-risking and re-risking. After
            costs, DrawdownGuard can trail a static 60/40 book.
          </p>
          <dl className="mt-3 space-y-1 font-mono text-xs">
            <div className="flex justify-between">
              <dt className="text-mute">DG OOS CAGR</dt>
              <dd>{pct(dg.cagr)}</dd>
            </div>
            <div className="flex justify-between">
              <dt className="text-mute">60/40 OOS CAGR</dt>
              <dd>{pct(c.cagr)}</dd>
            </div>
            <div className="flex justify-between">
              <dt className="text-mute">DG OOS turnover</dt>
              <dd>{pct(dg.annTurnover)}</dd>
            </div>
            <div className="flex justify-between">
              <dt className="text-mute">DG OOS cost drag</dt>
              <dd>{pct(dg.totalCostDragPct)}</dd>
            </div>
            <div className="flex justify-between">
              <dt className="text-mute">Underperforms 60/40</dt>
              <dd className={f.dgUnderperformsClassic ? 'text-crimson' : 'text-emerald'}>
                {f.dgUnderperformsClassic ? 'Yes' : 'No'}
              </dd>
            </div>
          </dl>
        </article>

        <article className="rounded-lg border border-line bg-panel-2 p-3">
          <h3 className="text-xs font-semibold uppercase tracking-wide text-amber">Regime detection lag</h3>
          <p className="mt-2 text-xs leading-relaxed text-mute">{f.lagNote}</p>
          <dl className="mt-3 space-y-1 font-mono text-xs">
            <div className="flex justify-between">
              <dt className="text-mute">Crash start</dt>
              <dd>{f.crashStartDate ?? 'n/a'}</dd>
            </div>
            <div className="flex justify-between">
              <dt className="text-mute">First crisis label</dt>
              <dd>{f.firstCrisisDate ?? 'n/a'}</dd>
            </div>
            <div className="flex justify-between">
              <dt className="text-mute">Lag</dt>
              <dd>
                {f.regimeLagDays === null
                  ? 'n/a'
                  : `${f.regimeLagDays} days (~${lagWeeks?.toFixed(1)} weeks)`}
              </dd>
            </div>
          </dl>
        </article>

        <article className="rounded-lg border border-line bg-panel-2 p-3">
          <h3 className="text-xs font-semibold uppercase tracking-wide text-amber">Correlation breakdown</h3>
          <p className="mt-2 text-xs leading-relaxed text-mute">{f.corrBreakdownNote}</p>
          <dl className="mt-3 space-y-1 font-mono text-xs">
            <div className="flex justify-between">
              <dt className="text-mute">Joint-loss days</dt>
              <dd>{f.corrBreakdownDays}</dd>
            </div>
            <div className="flex justify-between">
              <dt className="text-mute">Mean 60d corr</dt>
              <dd>{f.corrBreakdownMeanCorr.toFixed(2)}</dd>
            </div>
            <div className="flex justify-between">
              <dt className="text-mute">DG return on those days</dt>
              <dd>{pct(f.corrBreakdownDgReturn)}</dd>
            </div>
            <div className="flex justify-between">
              <dt className="text-mute">60/40 return on those days</dt>
              <dd>{pct(f.corrBreakdownClassicReturn)}</dd>
            </div>
          </dl>
        </article>
      </div>

      <div className="mt-4 rounded-lg border border-line bg-ink/40 p-3">
        <h3 className="text-xs font-semibold uppercase tracking-wide text-mist">
          Independent verification checklist
        </h3>
        <ul className="mt-2 list-disc space-y-1 pl-5 text-xs leading-relaxed text-mute">
          <li>Reproduce the run from the documented seed, split date, and cost sliders.</li>
          <li>Confirm that features at day t use only returns through t-1, and that weights from t-1 earn day-t returns.</li>
          <li>Recompute CAGR, max drawdown, Sharpe, VaR, and CVaR from the exported backtest CSV.</li>
          <li>Check whether equity-bond correlation is negative in the window you care about; 60/40 depends on that hedge.</li>
          <li>Treat regime probabilities as delayed statistical summaries, not trade signals or advice.</li>
          <li>Stress the result with higher transaction costs and a wider or tighter rebalance band.</li>
          <li>If you upload a CSV, verify column mapping, price-versus-return mode, and missing-asset fills.</li>
          <li>Do not rely on this lab for personalized allocation, suitability, or capital decisions.</li>
        </ul>
      </div>
    </section>
  )
}
