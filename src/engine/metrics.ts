import { mean, percentile, stdev } from './stats'
import type { DayRecord, PerformanceMetrics } from './types'

export function maxDrawdownFromEquity(equity: number[]): number {
  if (equity.length === 0) return 0
  let peak = equity[0]!
  let maxDd = 0
  for (const v of equity) {
    if (v > peak) peak = v
    const dd = v / peak - 1
    if (dd < maxDd) maxDd = dd
  }
  return maxDd
}

export function historicalVarCvar(returns: number[], alpha = 0.05): { var95: number; cvar95: number } {
  if (returns.length === 0) return { var95: 0, cvar95: 0 }
  const q = percentile(returns, alpha)
  const tail = returns.filter((r) => r <= q)
  const cvar = tail.length ? mean(tail) : q
  return { var95: -q, cvar95: -cvar }
}

export function computeMetrics(
  days: DayRecord[],
  cashReturns: number[],
  initialCapital: number,
): PerformanceMetrics {
  if (days.length === 0) {
    return {
      startDate: '',
      endDate: '',
      days: 0,
      years: 0,
      totalReturn: 0,
      cagr: 0,
      annVol: 0,
      sharpe: 0,
      sortino: 0,
      maxDrawdown: 0,
      calmar: 0,
      annTurnover: 0,
      totalCostDragDollars: 0,
      totalCostDragPct: 0,
      histVar95: 0,
      histCvar95: 0,
      finalEquity: initialCapital,
    }
  }

  const net = days.map((d) => d.netReturn)
  const equityPath = days.map((d) => d.equity)
  const startEquity = days[0]!.equity / (1 + days[0]!.netReturn)
  const finalEquity = days[days.length - 1]!.equity
  const totalReturn = finalEquity / startEquity - 1
  const years = days.length / 252
  const cagr = years > 0 ? (finalEquity / startEquity) ** (1 / years) - 1 : 0
  const annVol = stdev(net) * Math.sqrt(252)

  const excess = net.map((r, i) => r - (cashReturns[i] ?? 0))
  const sharpeDen = stdev(net)
  const sharpe = sharpeDen > 1e-12 ? (mean(excess) / sharpeDen) * Math.sqrt(252) : 0

  const downside = excess.map((e) => Math.min(0, e))
  const downDev = Math.sqrt(downside.reduce((s, v) => s + v * v, 0) / Math.max(downside.length, 1))
  const sortino = downDev > 1e-12 ? (mean(excess) / downDev) * Math.sqrt(252) : 0

  const maxDrawdown = maxDrawdownFromEquity([startEquity, ...equityPath])
  const calmar = Math.abs(maxDrawdown) > 1e-12 ? cagr / Math.abs(maxDrawdown) : 0
  const totalTurnover = days.reduce((s, d) => s + d.turnover, 0)
  const annTurnover = years > 0 ? totalTurnover / years : 0
  const totalCostDragPct = days.reduce((s, d) => s + d.costDrag, 0)
  const totalCostDragDollars = days.reduce((s, d) => {
    const equityBefore = d.equity / (1 + d.netReturn)
    return s + equityBefore * d.costDrag
  }, 0)
  const { var95, cvar95 } = historicalVarCvar(net, 0.05)

  return {
    startDate: days[0]!.date,
    endDate: days[days.length - 1]!.date,
    days: days.length,
    years,
    totalReturn,
    cagr,
    annVol,
    sharpe,
    sortino,
    maxDrawdown,
    calmar,
    annTurnover,
    totalCostDragDollars,
    totalCostDragPct,
    histVar95: var95,
    histCvar95: cvar95,
    finalEquity,
  }
}

export function sliceDays(days: DayRecord[], start: number, end: number): DayRecord[] {
  return days.filter((d) => d.index >= start && d.index < end)
}
