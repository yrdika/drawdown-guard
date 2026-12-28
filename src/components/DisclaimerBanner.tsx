export function DisclaimerBanner() {
  return (
    <div
      role="note"
      className="border-b border-amber-400/30 bg-amber-400/10 px-4 py-3 text-sm text-amber-100"
    >
      <div className="mx-auto flex max-w-7xl flex-col gap-1 sm:flex-row sm:items-start sm:gap-3">
        <span className="shrink-0 rounded bg-amber-400 px-2 py-0.5 text-xs font-semibold uppercase tracking-wide text-ink">
          Educational demonstration
        </span>
        <p className="leading-relaxed text-amber-50/90">
          DrawdownGuard is for educational risk analysis only. It is not personalized investment
          advice, not a solicitation, and not a forecast. Synthetic and uploaded histories can
          diverge sharply from live markets. No return, drawdown, or risk figure on this page is
          guaranteed.
        </p>
      </div>
    </div>
  )
}
