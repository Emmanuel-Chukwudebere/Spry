/**
 * BalanceHero — Figma: `BalanceHero` (COMPONENT)
 *
 * Per the Figma CSS: 320 wide, 12px column gap.
 *   Label     `Mobile/Caption` / `text-muted` — "Total Balance"
 *   Balance   `Mobile/Display/2XL` / `text` — a PLAIN text node, not an
 *             AmountText instance. The headline balance has no direction, so it
 *             takes no sign and no arrow; it is simply the position.
 *   Deltas    two columns, 20px apart, each a `Mobile/Caption` label over an
 *             AmountText(Small) — In and Out, which DO carry direction.
 *
 * Tone is deliberately neutral, not alarmist: this is the number a user sees
 * every time they open the app, so it states the position rather than judging it.
 */
import { cn } from "@/lib/utils"
import { AmountText } from "@/components/money/amount-text"

export type BalanceHeroProps = {
  /** Pre-formatted balance including its currency, e.g. "₦1,245,300". */
  balance: string
  /** Currency affix for the delta figures. */
  currency?: string
  /** Pre-formatted month-to-date inflow magnitude. */
  income?: string
  /** Pre-formatted month-to-date outflow magnitude. */
  expense?: string
  label?: string
  /**
   * Text style for the balance figure. Defaults to the Figma `Display/2XL`,
   * which steps up at tablet and desktop widths. Use `compact` inside a
   * fixed-width container — a phone mock, a narrow card — where the
   * viewport-driven step-up would overflow the frame.
   */
  scale?: "hero" | "compact"
  className?: string
}

function BalanceHero({
  balance,
  currency = "₦",
  income,
  expense,
  label = "Total Balance",
  scale = "hero",
  className,
}: BalanceHeroProps) {
  return (
    <div
      data-slot="balance-hero"
      className={cn("flex w-full flex-col items-start gap-3", className)}
    >
      <p className="w-full text-caption text-text-muted">{label}</p>

      {/* Plain text, per Figma — the headline balance has no direction to show. */}
      <p
        className={cn(
          "text-text tabular-nums",
          scale === "hero" ? "text-display-2xl" : "text-amount-lg",
        )}
      >
        {balance}
      </p>

      {(income || expense) && (
        <div className="flex w-full items-start gap-5">
          {income && (
            <div className="flex flex-col items-start gap-0.5">
              <span className="text-caption text-text-muted">This month in</span>
              <AmountText
                amount={income}
                currency={currency}
                direction="in"
                size="sm"
              />
            </div>
          )}
          {expense && (
            <div className="flex flex-col items-start gap-0.5">
              <span className="text-caption text-text-muted">
                This month out
              </span>
              <AmountText
                amount={expense}
                currency={currency}
                direction="out"
                size="sm"
              />
            </div>
          )}
        </div>
      )}
    </div>
  )
}

export { BalanceHero }
