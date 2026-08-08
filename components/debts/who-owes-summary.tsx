/**
 * WhoOwesSummary — Figma: `WhoOwesSummary` (COMPONENT)
 *
 * The two debt totals side by side, per currency. Both are labelled in full
 * ("Owed to you" / "You owe") — the whole value of this component is that a user
 * can tell the two apart at a glance without decoding an arrow or a colour.
 */
import { cn } from "@/lib/utils"
import { Card } from "@/components/ui/card"
import { AmountText } from "@/components/money/amount-text"

export type WhoOwesSummaryProps = {
  /** Pre-formatted total owed TO the user. */
  owedToMe: string
  /** Pre-formatted total the user owes. */
  iOwe: string
  currency?: string
  className?: string
}

function WhoOwesSummary({
  owedToMe,
  iOwe,
  currency = "₦",
  className,
}: WhoOwesSummaryProps) {
  return (
    <Card
      data-slot="who-owes-summary"
      className={cn("flex-row gap-0 p-0", className)}
    >
      <div className="flex flex-1 flex-col gap-1 p-4">
        <p className="text-caption text-text-muted">Owed to you</p>
        <AmountText
          amount={owedToMe}
          currency={currency}
          direction="in"
          size="md"
        />
      </div>

      <span aria-hidden className="w-px shrink-0 self-stretch bg-border" />

      <div className="flex flex-1 flex-col gap-1 p-4">
        <p className="text-caption text-text-muted">You owe</p>
        <AmountText amount={iOwe} currency={currency} direction="out" size="md" />
      </div>
    </Card>
  )
}

export { WhoOwesSummary }
