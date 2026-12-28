# DrawdownGuard

Regime-Aware Portfolio Risk & Stress-Test Lab for the **AI in Finance: Investing & Financial Decisions** hackathon.

DrawdownGuard is a 100% client-side, $0-cost workbench. It classifies market regimes with a local Gaussian model, allocates a five-asset book, and compares that overlay with transparent baselines under identical costs. Nothing on this page is personalized investment advice.

## Problem

A static 60/40 portfolio assumes equities and bonds diversify each other. That assumption fails in rate shocks, flash crashes, and choppy sideways markets. Students and self-directed learners need a lab that:

- shows how a regime-aware overlay changes drawdowns and costs,
- compares that overlay with fair baselines on the same path,
- and states, with live numbers, where the model fails.

## Intended users

- Hackathon judges evaluating technical depth, reproducibility, and financial honesty
- Students learning walk-forward evaluation, transaction-cost drag, and tail risk
- Educators demonstrating why a backtest without a failure case is incomplete

This project is not a broker, advisor, or trading system.

## Data sources and synthetic generation

No paid market-data API is used. Three deterministic datasets are generated in the browser from seeded Mulberry32 PRNGs, Box-Muller normals, and phase-specific drifts, volatilities, and correlation matrices (Cholesky draws).

| Dataset | Seed | Length | Purpose |
| --- | --- | --- | --- |
| Multi-Regime Market Cycle (2018–2025) | `20182025` | 1,760 trading days | Calm growth, liquidity crash, recovery, rate-shock stagflation, late-cycle volatility |
| Rate-Shock & Stagflation Stress | `20222023` | 750 trading days | Equities and bonds sell off together; gold, commodities, and cash are the buffers |
| Whipsaw Sideways Chop | `424242` | 750 trading days | Intentional failure case: false volatility spikes reverse quickly and turnover drag dominates |

Assets: `EQ` (US equities), `BOND` (Treasuries), `GOLD`, `CMDTY` (commodities), `CASH` (T-bills).

Users may also upload a CSV with a date column and asset return or price columns. The parser auto-detects headers and price-versus-return mode; the mapping can be edited before recomputation. A 120-row sample lives at `public/sample-returns.csv`.

These paths are synthetic teaching instruments. They are not historical reconstructions of SPY, TLT, or any live ticker.

## ML and quantitative methods

All computation is pure TypeScript in `src/engine/`.

1. **Zero-lookahead features.** At day `t`, `vol20`, `vol60`, `eqBondCorr60`, `trend60`, and `rollingDD` use returns through `t-1` only. Weights decided at the close of `t-1` earn day-`t` returns.
2. **Walk-forward split.** The first 40% of each dataset is the calibration / in-sample window. The final 60% is out-of-sample. Classifier parameters are frozen after calibration.
3. **Gaussian regime classifier.** In-sample feature rows are labeled with transparent heuristics, then a diagonal Gaussian likelihood model is fit for `Calm Growth`, `Inflation / Rate Stress`, and `Crisis / High-Vol`. Daily outputs are a regime label and a calibrated probability simplex.
4. **Adaptive allocator.** Regime probabilities blend target weights. A volatility target (default 10%) can scale risky sleeves into cash. Rebalances fire only when any weight drifts outside the band (default 3%).
5. **Costs.** Transaction cost (default 10 bps) and slippage (default 5 bps) are charged on two-way traded notional `sum |Δw|`. The same schedule applies to DrawdownGuard, 60/40, and equal-weight. All-equity buy-and-hold pays only the inception allocation.
6. **Metrics.** CAGR, annualized volatility, Sharpe (excess over cash), Sortino, max drawdown, Calmar, annualized turnover, total cost drag, historical 95% VaR/CVaR, and a seeded 1,000-path / 252-day Monte Carlo bootstrap of out-of-sample DrawdownGuard returns.
7. **Stress marks.** Ending DrawdownGuard weights are shocked with `-20% Equity Crash`, `+200 bps Rate Shock`, and `Correlation Spike to +0.7`.

## Reproducible evaluation results versus baseline

Default assumptions: 10 bps transaction cost, 5 bps slippage, 3% rebalance band, 10% volatility target, $100,000 initial capital. Figures below are **out-of-sample** and were produced by this repository's engine.

### Multi-Regime Market Cycle

Split date: 2020-09-14 (day 704).

| Strategy | CAGR | Vol | Sharpe | Max DD | Cost drag |
| --- | --- | --- | --- | --- | --- |
| DrawdownGuard | 12.61% | 8.27% | 1.11 | -7.59% | 3.36% |
| 60/40 Classic | 10.10% | 11.36% | 0.64 | -17.83% | 0.07% |
| Equal-Weight (1/N) | 10.30% | 7.30% | 0.97 | -7.53% | 0.11% |
| All-Equity Buy & Hold | 19.18% | 17.63% | 0.91 | -19.91% | 0.00% |

On this path DrawdownGuard cuts out-of-sample max drawdown versus 60/40. All-equity still prints a higher CAGR with a much deeper drawdown. Equal-weight is competitive on this particular synthetic mix.

### Rate-Shock & Stagflation Stress

Split date: 2022-02-28 (day 300).

| Strategy | CAGR | Vol | Sharpe | Max DD | Cost drag |
| --- | --- | --- | --- | --- | --- |
| DrawdownGuard | -4.76% | 9.76% | -0.95 | -13.45% | 0.80% |
| 60/40 Classic | -13.11% | 14.28% | -1.26 | -26.02% | 0.01% |
| Equal-Weight (1/N) | -2.18% | 8.82% | -0.76 | -11.04% | 0.02% |
| All-Equity Buy & Hold | -16.29% | 19.13% | -1.09 | -29.72% | 0.00% |

60/40 struggles when the equity-bond hedge fails. DrawdownGuard loses less than 60/40, and equal-weight is slightly better still because it already holds gold, commodities, and cash.

### Whipsaw Sideways Chop (intentional failure)

Split date: 2020-02-26 (day 300).

| Strategy | CAGR | Vol | Sharpe | Max DD | Cost drag |
| --- | --- | --- | --- | --- | --- |
| DrawdownGuard | 7.65% | 9.43% | 0.60 | -7.55% | 4.04% |
| 60/40 Classic | 13.67% | 11.62% | 0.98 | -12.02% | 0.02% |
| Equal-Weight (1/N) | 8.69% | 6.05% | 1.06 | -4.24% | 0.01% |
| All-Equity Buy & Hold | 16.88% | 19.48% | 0.79 | -18.94% | 0.00% |

DrawdownGuard **underperforms** 60/40 after costs. Out-of-sample turnover is about 1,510% annualized. This is the documented failure case, not a bug.

Reproduce with `npm test` (the suite asserts the multi-regime drawdown reduction and the whipsaw underperformance) or by loading each dataset in the UI with default sliders.

## Limitations and failure cases

- **Whipsaw drag.** False volatility spikes cause de-risking and re-risking. Fees and missed rebounds can erase the overlay's value.
- **Regime detection lag.** Rolling 20- and 60-day windows delay recognition. On the multi-regime path the first crisis label arrives 19 trading days after the pre-crash grind begins (2019-07-23 to 2019-08-19).
- **Correlation breakdown.** In rate-shock windows, equities and bonds can fall together. A bond sleeve is not a reliable hedge.
- **Synthetic data.** Seeded paths are reproducible teaching tools. They are not a substitute for live, survivorship-aware market history.
- **No advice.** Labels, weights, VaR, and stress marks are educational diagnostics.

Users should independently verify the seed, split, cost sliders, CSV mapping, zero-lookahead timing, and every exported metric before relying on any model output.

## Setup and run

Requirements: Node.js 22+ and npm.

```bash
npm ci
npm test
npm run dev
```

Production build and local preview:

```bash
npm run build
npm run preview
```

`vite.config.ts` sets `base: './'`, so the same build works on localhost and on a GitHub Pages project subpath such as `/drawdown-guard/`.

GitHub Pages: enable Pages with GitHub Actions as the source. `.github/workflows/deploy-pages.yml` runs `npm ci`, `npm test`, `npm run build`, `actions/upload-pages-artifact@v3`, and `actions/deploy-pages@v4`.

## Project layout

```
src/engine/     PRNG, datasets, features, classifier, allocator, backtest, metrics, Monte Carlo, CSV
src/components/ Dashboard panels
src/engine/engine.test.ts
.github/workflows/deploy-pages.yml
```

## Attribution and AI disclosure

- Runtime: React, Vite, TypeScript, Tailwind CSS, Recharts
- Tests: Vitest
- Fonts: IBM Plex Sans and IBM Plex Mono (Google Fonts)
- Synthetic datasets, classifier, and backtester: original TypeScript in this repository
- Implementation assistance: this repository was built with AI coding assistance (Grok / Cursor). All reported metrics were computed by the local engine, not copied from a market-data vendor.

## License

MIT. See `LICENSE`.
