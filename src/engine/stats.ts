export function mean(values: number[]): number {
  if (values.length === 0) return 0
  let s = 0
  for (const v of values) s += v
  return s / values.length
}

export function variance(values: number[], sample = true): number {
  if (values.length < 2) return 0
  const m = mean(values)
  let s = 0
  for (const v of values) {
    const d = v - m
    s += d * d
  }
  return s / (sample ? values.length - 1 : values.length)
}

export function stdev(values: number[], sample = true): number {
  return Math.sqrt(Math.max(0, variance(values, sample)))
}

export function covariance(a: number[], b: number[], sample = true): number {
  const n = Math.min(a.length, b.length)
  if (n < 2) return 0
  const ma = mean(a.slice(0, n))
  const mb = mean(b.slice(0, n))
  let s = 0
  for (let i = 0; i < n; i++) s += (a[i]! - ma) * (b[i]! - mb)
  return s / (sample ? n - 1 : n)
}

export function correlation(a: number[], b: number[]): number {
  const sa = stdev(a)
  const sb = stdev(b)
  if (sa < 1e-12 || sb < 1e-12) return 0
  return covariance(a, b) / (sa * sb)
}

export function percentile(values: number[], p: number): number {
  if (values.length === 0) return 0
  const sorted = [...values].sort((x, y) => x - y)
  const idx = (sorted.length - 1) * p
  const lo = Math.floor(idx)
  const hi = Math.ceil(idx)
  if (lo === hi) return sorted[lo]!
  const w = idx - lo
  return sorted[lo]! * (1 - w) + sorted[hi]! * w
}

export function clamp(x: number, lo: number, hi: number): number {
  return Math.min(hi, Math.max(lo, x))
}

export function softmax(logits: number[]): number[] {
  const max = Math.max(...logits)
  const exps = logits.map((z) => Math.exp(z - max))
  const sum = exps.reduce((a, b) => a + b, 0)
  return exps.map((e) => e / sum)
}

export function cholesky(matrix: number[][]): number[][] {
  const n = matrix.length
  const L = Array.from({ length: n }, () => Array<number>(n).fill(0))
  for (let i = 0; i < n; i++) {
    for (let j = 0; j <= i; j++) {
      let sum = matrix[i]![j]!
      for (let k = 0; k < j; k++) sum -= L[i]![k]! * L[j]![k]!
      if (i === j) {
        L[i]![j] = Math.sqrt(Math.max(sum, 1e-12))
      } else {
        L[i]![j] = sum / L[j]![j]!
      }
    }
  }
  return L
}

export function matVec(L: number[][], z: number[]): number[] {
  return L.map((row) => row.reduce((acc, v, j) => acc + v * (z[j] ?? 0), 0))
}

export function nearestCorrelation(corr: number[][]): number[][] {
  const n = corr.length
  const out = corr.map((row) => row.slice())
  for (let i = 0; i < n; i++) {
    out[i]![i] = 1
    for (let j = i + 1; j < n; j++) {
      const v = clamp(out[i]![j]!, -0.95, 0.95)
      out[i]![j] = v
      out[j]![i] = v
    }
  }
  return out
}
