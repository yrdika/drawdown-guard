import type { BacktestConfig } from '../engine/types'

interface Props {
  config: BacktestConfig
  onChange: (next: BacktestConfig) => void
}

function Slider({
  label,
  value,
  min,
  max,
  step,
  suffix,
  onChange,
}: {
  label: string
  value: number
  min: number
  max: number
  step: number
  suffix: string
  onChange: (v: number) => void
}) {
  return (
    <label className="block">
      <div className="mb-1 flex items-center justify-between text-xs text-mute">
        <span>{label}</span>
        <span className="font-mono text-mist">
          {value}
          {suffix}
        </span>
      </div>
      <input
        type="range"
        min={min}
        max={max}
        step={step}
        value={value}
        onChange={(e) => onChange(Number(e.target.value))}
        className="w-full accent-emerald-400"
      />
    </label>
  )
}

export function Controls({ config, onChange }: Props) {
  return (
    <section className="rounded-xl border border-line bg-panel p-4">
      <div className="mb-3 flex items-baseline justify-between gap-3">
        <h2 className="text-sm font-semibold tracking-wide text-mist">Live Assumptions & Cost Controls</h2>
        <p className="text-xs text-mute">Every slider recomputes the full backtest, baselines, and failure diagnostics.</p>
      </div>
      <div className="grid gap-4 md:grid-cols-2 xl:grid-cols-4">
        <Slider
          label="Transaction Cost"
          value={config.transactionCostBps}
          min={0}
          max={50}
          step={1}
          suffix=" bps"
          onChange={(transactionCostBps) => onChange({ ...config, transactionCostBps })}
        />
        <Slider
          label="Slippage"
          value={config.slippageBps}
          min={0}
          max={40}
          step={1}
          suffix=" bps"
          onChange={(slippageBps) => onChange({ ...config, slippageBps })}
        />
        <Slider
          label="Rebalance Band"
          value={config.rebalanceBandPct}
          min={0.5}
          max={10}
          step={0.5}
          suffix="%"
          onChange={(rebalanceBandPct) => onChange({ ...config, rebalanceBandPct })}
        />
        <Slider
          label="Volatility Target"
          value={config.volTargetPct}
          min={4}
          max={18}
          step={0.5}
          suffix="%"
          onChange={(volTargetPct) => onChange({ ...config, volTargetPct })}
        />
      </div>
    </section>
  )
}
