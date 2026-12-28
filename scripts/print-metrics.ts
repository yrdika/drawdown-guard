import { builtinDatasets } from '../src/engine/datasets'
import { runLab } from '../src/engine/runLab'
import { DEFAULT_CONFIG, STRATEGY_IDS } from '../src/engine/types'

function pct(x: number): string {
  return `${(x * 100).toFixed(2)}%`
}

for (const ds of builtinDatasets()) {
  const lab = runLab(ds, DEFAULT_CONFIG)
  console.log('\n===', ds.name, 'n=', ds.bars.length, 'split', lab.splitIndex, lab.splitDate)
  console.log('train counts', lab.model.trainCounts)
  console.log('lag', lab.failure.regimeLagDays, lab.failure.crashStartDate, lab.failure.firstCrisisDate)
  console.log('MC', pct(lab.monteCarlo.var95), pct(lab.monteCarlo.cvar95))
  for (const id of STRATEGY_IDS) {
    const m = lab.strategies[id].outOfSample
    const i = lab.strategies[id].inSample
    console.log(
      id,
      'OOS',
      'CAGR',
      pct(m.cagr),
      'Vol',
      pct(m.annVol),
      'Sharpe',
      m.sharpe.toFixed(2),
      'Sortino',
      m.sortino.toFixed(2),
      'MaxDD',
      pct(m.maxDrawdown),
      'Calmar',
      m.calmar.toFixed(2),
      'TO',
      pct(m.annTurnover),
      'Cost',
      pct(m.totalCostDragPct),
      'VaR',
      pct(m.histVar95),
      'CVaR',
      pct(m.histCvar95),
    )
    console.log(
      id,
      'IS ',
      'CAGR',
      pct(i.cagr),
      'Sharpe',
      i.sharpe.toFixed(2),
      'MaxDD',
      pct(i.maxDrawdown),
    )
  }
}
