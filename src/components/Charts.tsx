import { useMemo, useState } from 'react'
import {
  Area,
  CartesianGrid,
  ComposedChart,
  Legend,
  Line,
  ReferenceArea,
  ResponsiveContainer,
  Tooltip,
  XAxis,
  YAxis,
} from 'recharts'
import type { LabResult, RegimeId, StrategyId } from '../engine/types'
import { REGIME_LABELS, STRATEGY_IDS, STRATEGY_NAMES } from '../engine/types'
import { clsx, pct } from '../lib/format'

const COLORS: Record<StrategyId, string> = {
  drawdownGuard: '#34d399',
  classic6040: '#7dd3fc',
  equalWeight: '#fbbf24',
  allEquity: '#fb7185',
}

const REGIME_FILL: Record<RegimeId, string> = {
  calm: 'rgba(52, 211, 153, 0.08)',
  inflation: 'rgba(251, 191, 36, 0.10)',
  crisis: 'rgba(251, 113, 133, 0.12)',
}

interface Props {
  lab: LabResult
}

export function Charts({ lab }: Props) {
  const [enabled, setEnabled] = useState<Record<StrategyId, boolean>>({
    drawdownGuard: true,
    classic6040: true,
    equalWeight: true,
    allEquity: true,
  })

  const data = useMemo(() => {
    return lab.dataset.bars.map((bar, i) => {
      const dg = lab.strategies.drawdownGuard.days[i]!
      return {
        date: bar.date,
        regime: dg.regime,
        drawdownGuard: lab.strategies.drawdownGuard.days[i]!.equity,
        classic6040: lab.strategies.classic6040.days[i]!.equity,
        equalWeight: lab.strategies.equalWeight.days[i]!.equity,
        allEquity: lab.strategies.allEquity.days[i]!.equity,
        ddGuard: lab.strategies.drawdownGuard.days[i]!.drawdown,
        dd6040: lab.strategies.classic6040.days[i]!.drawdown,
        ddEw: lab.strategies.equalWeight.days[i]!.drawdown,
        ddEq: lab.strategies.allEquity.days[i]!.drawdown,
      }
    })
  }, [lab])

  const bands = useMemo(() => {
    const out: { start: string; end: string; regime: RegimeId }[] = []
    let cur: RegimeId | null = null
    let start = ''
    for (const row of data) {
      if (!row.regime) continue
      if (row.regime !== cur) {
        if (cur) out.push({ start, end: row.date, regime: cur })
        cur = row.regime
        start = row.date
      }
    }
    if (cur) out.push({ start, end: data[data.length - 1]!.date, regime: cur })
    return out
  }, [data])

  const splitDate = lab.splitDate

  return (
    <section className="space-y-4">
      <div className="flex flex-wrap items-center gap-2">
        {STRATEGY_IDS.map((id) => (
          <button
            key={id}
            type="button"
            onClick={() => setEnabled((s) => ({ ...s, [id]: !s[id] }))}
            className={clsx(
              'rounded-full border px-3 py-1 text-xs',
              enabled[id] ? 'border-transparent text-ink' : 'border-line text-mute',
            )}
            style={{ background: enabled[id] ? COLORS[id] : 'transparent' }}
          >
            {STRATEGY_NAMES[id]}
          </button>
        ))}
        <span className="ml-auto flex flex-wrap gap-2 text-[11px] text-mute">
          {(['calm', 'inflation', 'crisis'] as RegimeId[]).map((r) => (
            <span key={r} className="rounded-full border border-line px-2 py-0.5">
              {REGIME_LABELS[r]}
            </span>
          ))}
        </span>
      </div>

      <div className="rounded-xl border border-line bg-panel p-3">
        <div className="mb-2 flex items-center justify-between px-1">
          <h2 className="text-sm font-semibold">Cumulative Equity Curve</h2>
          <span className="text-xs text-mute">Shaded region marks the out-of-sample window from {splitDate}</span>
        </div>
        <div className="h-[340px]">
          <ResponsiveContainer width="100%" height="100%">
            <ComposedChart data={data} margin={{ top: 8, right: 12, left: 0, bottom: 0 }}>
              <CartesianGrid stroke="#24384d" strokeDasharray="3 3" />
              <XAxis dataKey="date" tick={{ fill: '#8aa0b8', fontSize: 11 }} minTickGap={48} />
              <YAxis tick={{ fill: '#8aa0b8', fontSize: 11 }} tickFormatter={(v) => `$${Math.round(v / 1000)}k`} />
              <Tooltip
                contentStyle={{ background: '#0e1a27', border: '1px solid #24384d', fontSize: 12 }}
                formatter={(value) => [`$${Number(value).toFixed(0)}`, '']}
              />
              <Legend />
              {bands.map((b) => (
                <ReferenceArea
                  key={`${b.start}-${b.regime}`}
                  x1={b.start}
                  x2={b.end}
                  fill={REGIME_FILL[b.regime]}
                  ifOverflow="extendDomain"
                />
              ))}
              <ReferenceArea x1={splitDate} x2={data[data.length - 1]!.date} fill="rgba(125, 211, 252, 0.04)" />
              {STRATEGY_IDS.filter((id) => enabled[id]).map((id) => (
                <Line
                  key={id}
                  type="monotone"
                  dataKey={id}
                  name={STRATEGY_NAMES[id]}
                  stroke={COLORS[id]}
                  dot={false}
                  strokeWidth={id === 'drawdownGuard' ? 2.4 : 1.5}
                />
              ))}
            </ComposedChart>
          </ResponsiveContainer>
        </div>
      </div>

      <div className="rounded-xl border border-line bg-panel p-3">
        <div className="mb-2 px-1">
          <h2 className="text-sm font-semibold">Drawdown Underwater Chart</h2>
        </div>
        <div className="h-[260px]">
          <ResponsiveContainer width="100%" height="100%">
            <ComposedChart data={data} margin={{ top: 8, right: 12, left: 0, bottom: 0 }}>
              <CartesianGrid stroke="#24384d" strokeDasharray="3 3" />
              <XAxis dataKey="date" tick={{ fill: '#8aa0b8', fontSize: 11 }} minTickGap={48} />
              <YAxis tick={{ fill: '#8aa0b8', fontSize: 11 }} tickFormatter={(v) => pct(Number(v), 0)} />
              <Tooltip
                contentStyle={{ background: '#0e1a27', border: '1px solid #24384d', fontSize: 12 }}
                formatter={(value) => [pct(Number(value)), '']}
              />
              <Legend />
              {enabled.drawdownGuard && (
                <Area type="monotone" dataKey="ddGuard" name="DrawdownGuard DD" stroke="#34d399" fill="rgba(52,211,153,0.18)" />
              )}
              {enabled.classic6040 && (
                <Line type="monotone" dataKey="dd6040" name="60/40 DD" stroke="#7dd3fc" dot={false} />
              )}
              {enabled.equalWeight && (
                <Line type="monotone" dataKey="ddEw" name="1/N DD" stroke="#fbbf24" dot={false} />
              )}
              {enabled.allEquity && (
                <Line type="monotone" dataKey="ddEq" name="All-Equity DD" stroke="#fb7185" dot={false} />
              )}
            </ComposedChart>
          </ResponsiveContainer>
        </div>
      </div>
    </section>
  )
}
