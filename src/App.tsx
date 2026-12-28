import { useMemo, useState } from 'react'
import { Charts } from './components/Charts'
import { ComparisonTable } from './components/ComparisonTable'
import { Controls } from './components/Controls'
import { CsvUploader } from './components/CsvUploader'
import { DisclaimerBanner } from './components/DisclaimerBanner'
import { FailurePanel } from './components/FailurePanel'
import { KpiStrip } from './components/KpiStrip'
import { MonteCarloPanel } from './components/MonteCarloPanel'
import { builtinDatasets } from './engine/datasets'
import { buildBacktestCsv, buildMarkdownReport, downloadText } from './engine/report'
import { runLab } from './engine/runLab'
import type { BacktestConfig, Dataset } from './engine/types'
import { DEFAULT_CONFIG } from './engine/types'
import { clsx } from './lib/format'

const BUILTINS = builtinDatasets()

export default function App() {
  const [dataset, setDataset] = useState<Dataset>(BUILTINS[0]!)
  const [config, setConfig] = useState<BacktestConfig>(DEFAULT_CONFIG)

  const computed = useMemo(() => {
    try {
      return { lab: runLab(dataset, config), error: null as string | null }
    } catch (err) {
      return { lab: null, error: err instanceof Error ? err.message : 'Backtest failed' }
    }
  }, [dataset, config])
  const lab = computed.lab
  const runError = computed.error

  return (
    <div className="min-h-screen">
      <DisclaimerBanner />
      <header className="border-b border-line bg-panel/80">
        <div className="mx-auto flex max-w-7xl flex-col gap-4 px-4 py-5 lg:flex-row lg:items-end lg:justify-between">
          <div>
            <div className="text-xs uppercase tracking-[0.2em] text-emerald">Regime-Aware Portfolio Risk Lab</div>
            <h1 className="mt-1 text-3xl font-semibold tracking-tight text-mist">DrawdownGuard</h1>
            <p className="mt-2 max-w-2xl text-sm leading-relaxed text-mute">
              Local Gaussian regime classifier, walk-forward backtest, and stress lab for a five-asset
              book. No backend. No paid market-data API. Every figure is computed in this browser.
            </p>
          </div>
          <div className="flex flex-wrap gap-2">
            <button
              type="button"
              className="rounded-lg border border-line bg-panel-2 px-3 py-2 text-xs hover:border-emerald"
              onClick={() => lab && downloadText('drawdownguard-evaluation.md', buildMarkdownReport(lab), 'text/markdown')}
            >
              Export Evaluation Report (.md)
            </button>
            <button
              type="button"
              className="rounded-lg border border-line bg-panel-2 px-3 py-2 text-xs hover:border-emerald"
              onClick={() => lab && downloadText('drawdownguard-backtest.csv', buildBacktestCsv(lab), 'text/csv')}
            >
              Export Backtest CSV
            </button>
          </div>
        </div>
      </header>

      <main className="mx-auto flex max-w-7xl flex-col gap-5 px-4 py-5">
        <section className="rounded-xl border border-line bg-panel p-4">
          <div className="mb-3 text-sm font-semibold">Dataset</div>
          <div className="flex flex-wrap gap-2">
            {BUILTINS.map((ds) => (
              <button
                key={ds.id}
                type="button"
                onClick={() => setDataset(ds)}
                className={clsx(
                  'rounded-lg border px-3 py-2 text-left text-xs',
                  dataset.id === ds.id ? 'border-emerald bg-emerald/10 text-mist' : 'border-line text-mute',
                )}
              >
                <div className="font-medium">{ds.shortName}</div>
                <div className="mt-0.5 text-[11px] opacity-80">{ds.bars.length} days · seed {ds.seed}</div>
              </button>
            ))}
          </div>
          <p className="mt-3 text-xs font-medium text-mist">{dataset.name}</p>
          <p className="mt-1 text-xs leading-relaxed text-mute">{dataset.description}</p>
          <div className="mt-3">
            <CsvUploader onLoad={setDataset} />
          </div>
        </section>

        <Controls config={config} onChange={setConfig} />

        {runError && <div className="rounded-xl border border-crimson/40 bg-crimson/10 p-3 text-sm text-crimson">{runError}</div>}

        {lab && (
          <>
            <KpiStrip lab={lab} />
            <Charts lab={lab} />
            <ComparisonTable lab={lab} />
            <MonteCarloPanel lab={lab} />
            <FailurePanel lab={lab} />
            <section className="rounded-xl border border-line bg-panel p-4 text-xs leading-relaxed text-mute">
              <h2 className="text-sm font-semibold text-mist">Method notes</h2>
              <p className="mt-2">
                Features at day t (`vol20`, `vol60`, `eqBondCorr60`, `trend60`, `rollingDD`) use returns
                through t-1 only. The diagonal Gaussian classifier is fit on the first 40% of the sample.
                Weights decided at the close of t-1 earn day-t returns. Transaction costs and slippage are
                charged on two-way traded notional. Baselines share the same cost model. Cash is the
                residual volatility-target sleeve.
              </p>
              <p className="mt-2">
                Calibration counts — calm {lab.model.trainCounts.calm}, inflation {lab.model.trainCounts.inflation},
                crisis {lab.model.trainCounts.crisis}. Split date {lab.splitDate}.
              </p>
            </section>
          </>
        )}
      </main>
    </div>
  )
}
