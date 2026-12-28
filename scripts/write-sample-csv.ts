import { writeFileSync } from 'node:fs'
import { buildMultiRegimeDataset } from '../src/engine/datasets'

const ds = buildMultiRegimeDataset()
const rows = ['Date,EQ,BOND,GOLD,CMDTY,CASH']
for (const b of ds.bars.slice(0, 120)) {
  rows.push([b.date, b.returns.EQ, b.returns.BOND, b.returns.GOLD, b.returns.CMDTY, b.returns.CASH].join(','))
}
writeFileSync('public/sample-returns.csv', `${rows.join('\n')}\n`)
console.log(`wrote ${rows.length - 1} rows`)
