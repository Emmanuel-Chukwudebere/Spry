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
import { MoneyFigure } from "@/components/money/money-figure"

export type BalanceHeroProps = {
  /**
   * Integer minor units — kobo. This was a pre-formatted string including the currency
   * ("₦1,245,300") rendered whole in `text-display-2xl`, i.e. Syne at 36–44px — the single
   * worst place in the product for Syne's ₦ overrun, because the defect scales with type
   * size and this is the largest figure the app draws. `MoneyFigure` keeps the symbol in the
   * body face and the digits in Syne.
   */
  balanceKobo: number
  /**
   * Currency affix for the two delta figures, which arrive PRE-FORMATTED — so this is a
   * display symbol ("₦", "£"), not a code.
   *
   * It is separate from `currencyCode` below because the two do different jobs: the deltas are
   * strings the caller already formatted, while the balance is a number this component formats
   * itself and therefore needs a real ISO code for. Collapsing them would mean either passing
   * a symbol to `Intl` (which throws) or re-deriving a symbol from a code (which gets it wrong
   * for the locales where the symbol is not the first thing in the string).
   */
  currency?: string
  /** ISO 4217 code for the balance figure. Defaults to the home market. */
  currencyCode?: string
  /** BCP 47 tag for the balance figure. */
  locale?: string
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
  balanceKobo,
  currency = "₦",
  currencyCode = "NGN",
  locale = "en-NG",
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
      <MoneyFigure
        kobo={balanceKobo}
        currency={currencyCode}
        locale={locale}
        as="p"
        className={cn(
          "text-text",
          scale === "hero" ? "text-display-2xl" : "text-amount-lg",
        )}
      />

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
