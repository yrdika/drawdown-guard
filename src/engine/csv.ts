import type { AssetId, Dataset, MarketBar, Weights } from './types'
import { ASSETS, emptyWeights } from './types'

export interface CsvColumnMap {
  date: string
  EQ?: string
  BOND?: string
  GOLD?: string
  CMDTY?: string
  CASH?: string
  mode: 'returns' | 'prices'
}

export interface CsvParseResult {
  headers: string[]
  rows: Record<string, string>[]
  detected: CsvColumnMap
}

const DATE_ALIASES = ['date', 'datetime', 'time', 'timestamp', 'day']
const ASSET_ALIASES: Record<AssetId, string[]> = {
  EQ: ['eq', 'equity', 'equities', 'spy', 'spx', 'stock', 'stocks', 'us_eq', 'usequities'],
  BOND: ['bond', 'bonds', 'tlt', 'ief', 'treasury', 'treasuries', 'ust', 'agg'],
  GOLD: ['gold', 'gld', 'xau'],
  CMDTY: ['cmdty', 'commodity', 'commodities', 'dbc', 'gsg', 'oil'],
  CASH: ['cash', 'tbill', 't-bill', 'tbills', 'bil', 'rf', 'riskfree'],
}

function splitCsvLine(line: string): string[] {
  const out: string[] = []
  let cur = ''
  let inQuotes = false
  for (let i = 0; i < line.length; i++) {
    const ch = line[i]!
    if (ch === '"') {
      if (inQuotes && line[i + 1] === '"') {
        cur += '"'
        i += 1
      } else {
        inQuotes = !inQuotes
      }
    } else if (ch === ',' && !inQuotes) {
      out.push(cur.trim())
      cur = ''
    } else {
      cur += ch
    }
  }
  out.push(cur.trim())
  return out
}

function norm(h: string): string {
  return h.trim().toLowerCase().replace(/[^a-z0-9]+/g, '')
}

function detectDate(headers: string[]): string | undefined {
  for (const h of headers) {
    if (DATE_ALIASES.includes(norm(h))) return h
  }
  return headers[0]
}

function detectAsset(headers: string[], asset: AssetId): string | undefined {
  const aliases = ASSET_ALIASES[asset]
  for (const h of headers) {
    const n = norm(h)
    if (aliases.includes(n) || n === asset.toLowerCase()) return h
    if (n.endsWith('ret') && aliases.includes(n.slice(0, -3))) return h
    if (n.endsWith('return') && aliases.includes(n.slice(0, -6))) return h
    if (n.endsWith('px') && aliases.includes(n.slice(0, -2))) return h
    if (n.endsWith('price') && aliases.includes(n.slice(0, -5))) return h
  }
  return undefined
}

function looksLikePrices(values: number[]): boolean {
  if (values.length === 0) return false
  const abs = values.map((v) => Math.abs(v)).sort((a, b) => a - b)
  const median = abs[Math.floor(abs.length / 2)] ?? 0
  return median > 2
}

export function parseCsv(text: string): CsvParseResult {
  const lines = text
    .replace(/^\uFEFF/, '')
    .split(/\r?\n/)
    .map((l) => l.trim())
    .filter((l) => l.length > 0)
  if (lines.length < 3) {
    throw new Error('CSV must include a header row and at least two data rows.')
  }
  const headers = splitCsvLine(lines[0]!)
  const rows: Record<string, string>[] = []
  for (let i = 1; i < lines.length; i++) {
    const cols = splitCsvLine(lines[i]!)
    const row: Record<string, string> = {}
    headers.forEach((h, idx) => {
      row[h] = cols[idx] ?? ''
    })
    rows.push(row)
  }

  const date = detectDate(headers) ?? headers[0]!
  const detected: CsvColumnMap = {
    date,
    EQ: detectAsset(headers, 'EQ'),
    BOND: detectAsset(headers, 'BOND'),
    GOLD: detectAsset(headers, 'GOLD'),
    CMDTY: detectAsset(headers, 'CMDTY'),
    CASH: detectAsset(headers, 'CASH'),
    mode: 'returns',
  }

  const probeCol = detected.EQ ?? detected.BOND ?? headers.find((h) => h !== date)
  if (probeCol) {
    const nums = rows
      .map((r) => Number(r[probeCol]))
      .filter((v) => Number.isFinite(v))
    detected.mode = looksLikePrices(nums) ? 'prices' : 'returns'
  }

  return { headers, rows, detected }
}

function parseNumber(raw: string): number {
  const cleaned = raw.replace(/%/g, '').replace(/\$/g, '').trim()
  const n = Number(cleaned)
  if (!Number.isFinite(n)) throw new Error(`Non-numeric value: ${raw}`)
  return raw.includes('%') ? n / 100 : n
}

export function datasetFromCsv(
  text: string,
  mapping?: Partial<CsvColumnMap>,
  name = 'Custom CSV Upload',
): Dataset {
  const parsed = parseCsv(text)
  const map: CsvColumnMap = {
    ...parsed.detected,
    ...mapping,
    date: mapping?.date ?? parsed.detected.date,
    mode: mapping?.mode ?? parsed.detected.mode,
  }
  if (!map.EQ) {
    throw new Error('CSV mapping requires an equity (EQ) column.')
  }

  const bars: MarketBar[] = []
  const prices = emptyWeights()
  for (const a of ASSETS) prices[a] = 100

  let prevPrices: Weights | null = null

  for (const row of parsed.rows) {
    const date = row[map.date]
    if (!date) continue
    const returns = emptyWeights()
    const currentPrices = emptyWeights()

    for (const asset of ASSETS) {
      const col = map[asset]
      if (!col) {
        returns[asset] = asset === 'CASH' ? 0.02 / 252 : 0
        currentPrices[asset] = prices[asset]
        continue
      }
      const value = parseNumber(row[col] ?? '')
      if (map.mode === 'prices') {
        currentPrices[asset] = value
        if (prevPrices) {
          const prev = prevPrices[asset]
          returns[asset] = prev !== 0 ? value / prev - 1 : 0
        } else {
          returns[asset] = 0
        }
      } else {
        returns[asset] = value
        currentPrices[asset] = prices[asset] * (1 + value)
      }
    }

    if (map.mode === 'prices' && prevPrices === null) {
      prevPrices = { ...currentPrices }
      for (const a of ASSETS) prices[a] = currentPrices[a]
      continue
    }

    for (const a of ASSETS) prices[a] = currentPrices[a]
    bars.push({
      date,
      returns: { ...returns },
      prices: { ...prices },
    })
    prevPrices = { ...currentPrices }
  }

  if (bars.length < 80) {
    throw new Error('CSV needs at least 80 usable return rows after parsing.')
  }

  return {
    id: 'custom-csv',
    name,
    shortName: 'Custom CSV',
    description: 'User-supplied daily returns or prices mapped onto the five-asset universe.',
    seed: 0,
    source: 'csv',
    bars,
  }
}
