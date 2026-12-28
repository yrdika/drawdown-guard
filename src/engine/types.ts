export const ASSETS = ['EQ', 'BOND', 'GOLD', 'CMDTY', 'CASH'] as const
export type AssetId = (typeof ASSETS)[number]

export const REGIMES = ['calm', 'inflation', 'crisis'] as const
export type RegimeId = (typeof REGIMES)[number]

export const STRATEGY_IDS = [
  'drawdownGuard',
  'classic6040',
  'equalWeight',
  'allEquity',
] as const
export type StrategyId = (typeof STRATEGY_IDS)[number]

export type Weights = Record<AssetId, number>
export type RegimeProbs = Record<RegimeId, number>

export interface FeatureVector {
  vol20: number
  vol60: number
  eqBondCorr60: number
  trend60: number
  rollingDD: number
}

export interface MarketBar {
  date: string
  returns: Weights
  prices: Weights
  /** Hidden generator label for diagnostics only. Never used by the classifier. */
  truePhase?: string
}

export interface Dataset {
  id: string
  name: string
  shortName: string
  description: string
  seed: number
  source: 'synthetic' | 'csv'
  bars: MarketBar[]
}

export interface BacktestConfig {
  transactionCostBps: number
  slippageBps: number
  rebalanceBandPct: number
  volTargetPct: number
  initialCapital: number
}

export const DEFAULT_CONFIG: BacktestConfig = {
  transactionCostBps: 10,
  slippageBps: 5,
  rebalanceBandPct: 3,
  volTargetPct: 10,
  initialCapital: 100_000,
}

export interface DayRecord {
  date: string
  index: number
  features: FeatureVector | null
  regime: RegimeId | null
  probs: RegimeProbs | null
  /** Weights decided at close of t-1 and applied to this day's returns. */
  weights: Weights
  targetWeights: Weights
  grossReturn: number
  netReturn: number
  costDrag: number
  turnover: number
  rebalanced: boolean
  equity: number
  drawdown: number
}

export interface PerformanceMetrics {
  startDate: string
  endDate: string
  days: number
  years: number
  totalReturn: number
  cagr: number
  annVol: number
  sharpe: number
  sortino: number
  maxDrawdown: number
  calmar: number
  annTurnover: number
  totalCostDragDollars: number
  totalCostDragPct: number
  histVar95: number
  histCvar95: number
  finalEquity: number
}

export interface GaussianRegimeModel {
  featureNames: (keyof FeatureVector)[]
  scalerMean: number[]
  scalerStd: number[]
  means: Record<RegimeId, number[]>
  variances: Record<RegimeId, number[]>
  priors: RegimeProbs
  trainCounts: Record<RegimeId, number>
  calibrationEndIndex: number
}

export interface StrategyResult {
  id: StrategyId
  name: string
  days: DayRecord[]
  equity: number[]
  full: PerformanceMetrics
  inSample: PerformanceMetrics
  outOfSample: PerformanceMetrics
}

export interface MonteCarloResult {
  paths: number
  horizonDays: number
  seed: number
  var95: number
  cvar95: number
  medianTerminal: number
  p05Terminal: number
  p95Terminal: number
  histogram: { binStart: number; binEnd: number; count: number }[]
  terminalReturns: number[]
}

export interface StressScenarioResult {
  id: string
  name: string
  description: string
  portfolioShock: number
  shockedEquity: number
  assetShocks: Weights
}

export interface FailureDiagnostics {
  regimeLagDays: number | null
  crashStartDate: string | null
  firstCrisisDate: string | null
  lagNote: string
  whipsawTurnover: number
  whipsawCostDragPct: number
  dgOosCagr: number
  classicOosCagr: number
  dgUnderperformsClassic: boolean
  corrBreakdownDays: number
  corrBreakdownMeanCorr: number
  corrBreakdownDgReturn: number
  corrBreakdownClassicReturn: number
  corrBreakdownNote: string
}

export interface LabResult {
  dataset: Dataset
  config: BacktestConfig
  splitIndex: number
  splitDate: string
  model: GaussianRegimeModel
  strategies: Record<StrategyId, StrategyResult>
  monteCarlo: MonteCarloResult
  stress: StressScenarioResult[]
  failure: FailureDiagnostics
  activeRegime: RegimeId | null
  activeProbs: RegimeProbs | null
}

export const STRATEGY_NAMES: Record<StrategyId, string> = {
  drawdownGuard: 'DrawdownGuard (Regime-Aware)',
  classic6040: '60/40 Classic',
  equalWeight: 'Equal-Weight (1/N)',
  allEquity: 'All-Equity Buy & Hold',
}

export const REGIME_LABELS: Record<RegimeId, string> = {
  calm: 'Calm Growth',
  inflation: 'Inflation / Rate Stress',
  crisis: 'Crisis / High-Vol',
}

export const ASSET_LABELS: Record<AssetId, string> = {
  EQ: 'US Equities',
  BOND: 'Treasury Bonds',
  GOLD: 'Gold',
  CMDTY: 'Commodities',
  CASH: 'Cash / T-Bills',
}

export function emptyWeights(): Weights {
  return { EQ: 0, BOND: 0, GOLD: 0, CMDTY: 0, CASH: 0 }
}

export function cloneWeights(w: Weights): Weights {
  return { EQ: w.EQ, BOND: w.BOND, GOLD: w.GOLD, CMDTY: w.CMDTY, CASH: w.CASH }
}

export function normalizeWeights(w: Weights): Weights {
  const sum = ASSETS.reduce((acc, a) => acc + w[a], 0)
  if (sum <= 0) {
    return { EQ: 0, BOND: 0, GOLD: 0, CMDTY: 0, CASH: 1 }
  }
  const out = emptyWeights()
  for (const a of ASSETS) out[a] = w[a] / sum
  return out
}

export function weightsFromArray(values: number[]): Weights {
  return {
    EQ: values[0] ?? 0,
    BOND: values[1] ?? 0,
    GOLD: values[2] ?? 0,
    CMDTY: values[3] ?? 0,
    CASH: values[4] ?? 0,
  }
}

export function weightsToArray(w: Weights): number[] {
  return ASSETS.map((a) => w[a])
}
