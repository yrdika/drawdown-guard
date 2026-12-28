import { useState } from 'react'
import { datasetFromCsv, parseCsv, type CsvColumnMap } from '../engine/csv'
import type { Dataset } from '../engine/types'
import { ASSETS } from '../engine/types'

interface Props {
  onLoad: (dataset: Dataset) => void
}

export function CsvUploader({ onLoad }: Props) {
  const [text, setText] = useState<string | null>(null)
  const [headers, setHeaders] = useState<string[]>([])
  const [map, setMap] = useState<CsvColumnMap | null>(null)
  const [error, setError] = useState<string | null>(null)

  function ingest(raw: string) {
    try {
      const parsed = parseCsv(raw)
      setText(raw)
      setHeaders(parsed.headers)
      setMap(parsed.detected)
      setError(null)
    } catch (err) {
      setError(err instanceof Error ? err.message : 'Unable to parse CSV')
    }
  }

  function apply() {
    if (!text || !map) return
    try {
      const ds = datasetFromCsv(text, map)
      onLoad(ds)
      setError(null)
    } catch (err) {
      setError(err instanceof Error ? err.message : 'Unable to build dataset')
    }
  }

  return (
    <div className="rounded-xl border border-line bg-panel p-4">
      <div className="flex flex-wrap items-center gap-3">
        <label className="cursor-pointer rounded-lg border border-line bg-panel-2 px-3 py-2 text-xs hover:border-emerald">
          Upload CSV
          <input
            type="file"
            accept=".csv,text/csv"
            className="hidden"
            onChange={async (e) => {
              const file = e.target.files?.[0]
              if (!file) return
              ingest(await file.text())
            }}
          />
        </label>
        <span className="text-xs text-mute">Date plus asset return or price columns. Auto-detected, then editable.</span>
      </div>
      {map && (
        <div className="mt-3 grid gap-2 sm:grid-cols-3 lg:grid-cols-6">
          <label className="text-xs text-mute">
            Date
            <select
              className="mt-1 w-full rounded border border-line bg-ink px-2 py-1 text-mist"
              value={map.date}
              onChange={(e) => setMap({ ...map, date: e.target.value })}
            >
              {headers.map((h) => (
                <option key={h}>{h}</option>
              ))}
            </select>
          </label>
          {ASSETS.map((asset) => (
            <label key={asset} className="text-xs text-mute">
              {asset}
              <select
                className="mt-1 w-full rounded border border-line bg-ink px-2 py-1 text-mist"
                value={map[asset] ?? ''}
                onChange={(e) => setMap({ ...map, [asset]: e.target.value || undefined })}
              >
                <option value="">(fill default)</option>
                {headers.map((h) => (
                  <option key={h}>{h}</option>
                ))}
              </select>
            </label>
          ))}
          <label className="text-xs text-mute">
            Mode
            <select
              className="mt-1 w-full rounded border border-line bg-ink px-2 py-1 text-mist"
              value={map.mode}
              onChange={(e) => setMap({ ...map, mode: e.target.value as 'returns' | 'prices' })}
            >
              <option value="returns">Returns</option>
              <option value="prices">Prices</option>
            </select>
          </label>
        </div>
      )}
      {map && (
        <button
          type="button"
          onClick={apply}
          className="mt-3 rounded-lg bg-emerald px-3 py-1.5 text-xs font-semibold text-ink"
        >
          Recompute from CSV
        </button>
      )}
      {error && <p className="mt-2 text-xs text-crimson">{error}</p>}
    </div>
  )
}
