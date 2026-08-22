/**
 * GoalCard — Figma: `GoalCard` (COMPONENT)
 *
 * Per the Figma CSS: a `bg-elevated` card at radius 16, 16px padding, 10px gap.
 *   Name       `Mobile/Heading/H4` / `text`
 *   Progress   8px track at radius 4, `border-strong` — a DARKER track than
 *              BudgetBar's `border`, so the accent fill reads at a glance
 *   Amounts    space-between: saved (`text-muted`) and target (`text-faint`),
 *              both `Mobile/Body/Small`
 *   Nudge      14px tick-circle + `Mobile/Caption` projected date (`text-muted`)
 *
 * The projection is the point of the card — "on track for December" is actionable
 * in a way a percentage is not, which is why Figma shows no percentage here.
 */
import { cn } from "@/lib/utils"
import { Icon } from "@/components/ui/icon"
import { MoneyFigure, formatKobo } from "@/components/money/money-figure"

export type GoalCardProps = {
  name: string
  /**
   * Integer minor units — kobo. NOT a formatted string, and NOT accompanied by a separate
   * `ratio`, which is the whole point of this signature.
   *
   * The previous version took `saved` and `target` as pre-formatted strings PLUS a `ratio`
   * number, which meant nothing stopped a caller passing "₦150,000 saved", "of ₦250,000"
   * and `ratio={0.9}` — a bar that contradicts the figures printed directly beneath it. In
   * a money app a progress bar that overstates a goal is not a cosmetic bug; it is the
   * component asserting something false, and it looks entirely deliberate.
   *
   * Given the real numbers the component cannot disagree with itself: the bar is derived,
   * so there is no second source of truth to keep in sync.
   */
  savedKobo: number
  targetKobo: number
  /** e.g. "On track — projected Dec 2026". */
  projectedDate?: string
  /**
   * ISO 4217 code and BCP 47 locale for the amounts. Default to the home market, so every
   * existing caller is unchanged.
   *
   * These exist because the amounts render through `MoneyFigure`, which formats them — a
   * component that formats money and cannot be told which currency it is does not fail, it
   * mislabels. A GBP ledger drawn with a ₦ is worse than one drawn with no symbol at all.
   */
  currency?: string
  locale?: string
  className?: string
}

function GoalCard({
  name,
  savedKobo,
  targetKobo,
  projectedDate,
  currency = "NGN",
  locale = "en-NG",
  className,
}: GoalCardProps) {
  /* Guard the denominator: a goal with a zero or missing target is a real state (a user
     naming a goal before deciding the amount), and it must read as 0% rather than NaN. */
  const ratio = targetKobo > 0 ? savedKobo / targetKobo : 0
  const pct = Math.max(0, Math.min(1, ratio)) * 100

  return (
    <div
      data-slot="goal-card"
      className={cn(
        "flex flex-col items-start gap-2.5 rounded-2xl bg-bg-elevated p-4",
        className,
      )}
    >
      <p className="w-full text-h4 text-text">{name}</p>

      <div
        role="progressbar"
        aria-valuenow={Math.round(pct)}
        aria-valuemin={0}
        aria-valuemax={100}
        aria-label={`${name}: ${formatKobo(savedKobo, currency, locale)} of ${formatKobo(targetKobo, currency, locale)}`}
        className="h-2 w-full overflow-hidden rounded bg-border-strong"
      >
        <span
          className="block h-full rounded bg-accent transition-[width] duration-(--duration-slow) ease-out motion-reduce:transition-none"
          style={{ width: `${pct}%` }}
        />
      </div>

      {/* Amount styles, not Body/Small — every figure in the product is Syne and
          tabular. See the note in budget-bar.tsx. */}
      {/* "saved" and "of" are words, not figures, so they stay in the body face while the
          amounts are Syne. MoneyFigure keeps the ₦ out of Syne — see its own note. */}
      <div className="flex w-full items-center justify-between gap-2">
        <span className="text-amount-sm text-text">
          <MoneyFigure kobo={savedKobo} currency={currency} locale={locale} />
          <span className="font-sans text-body-sm text-text-muted"> saved</span>
        </span>
        <span className="text-amount-sm text-text-faint">
          <span className="font-sans text-body-sm"> of </span>
          <MoneyFigure kobo={targetKobo} currency={currency} locale={locale} />
        </span>
      </div>

      {projectedDate && (
        <p className="flex w-full items-center gap-1.5 text-caption text-text-muted">
          <Icon name="tick-circle" className="size-3.5" />
          {projectedDate}
        </p>
      )}
    </div>
  )
}

export { GoalCard }
