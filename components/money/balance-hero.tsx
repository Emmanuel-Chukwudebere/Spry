/**
 * BalanceHero — Figma: `BalanceHero` (COMPONENT)
 *
 * The Home hero: one big balance with this month's in/out beneath it. Tone is
 * deliberately neutral, not alarmist — this is the number a user sees every time
 * they open the app, so it states the position rather than judging it.
 */
import { cn } from "@/lib/utils"
import { AmountText } from "@/components/money/amount-text"

export type BalanceHeroProps = {
  /** Pre-formatted magnitude, e.g. "1,245,300". */
  balance: string
  currency?: string
  /** Pre-formatted month-to-date inflow. */
  income?: string
  /** Pre-formatted month-to-date outflow. */
  expense?: string
  label?: string
  /**
   * Size of the balance figure, passed through to AmountText. Defaults to `lg`
   * (the hero style), which steps up at tablet and desktop widths. Use `md`
   * inside a fixed-width container — a phone mock, a narrow card — where the
   * viewport-driven step-up would overflow the frame.
   */
  size?: "sm" | "md" | "lg"
  className?: string
}

function BalanceHero({
  balance,
  currency = "₦",
  income,
  expense,
  label = "Your money at a glance",
  size = "lg",
  className,
}: BalanceHeroProps) {
  return (
    <div
      data-slot="balance-hero"
      className={cn("flex flex-col gap-2", className)}
    >
      <p className="text-caption text-text-muted">{label}</p>

      <AmountText
        amount={balance}
        currency={currency}
        direction="neutral"
        size={size}
      />

      {(income || expense) && (
        <div className="mt-1 flex items-center gap-4">
          {income && (
            <div className="flex flex-col gap-0.5">
              <span className="text-caption text-text-muted">In</span>
              <AmountText
                amount={income}
                currency={currency}
                direction="in"
                size="sm"
              />
            </div>
          )}
          {expense && (
            <div className="flex flex-col gap-0.5">
              <span className="text-caption text-text-muted">Out</span>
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
