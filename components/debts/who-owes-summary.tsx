/**
 * WhoOwesSummary — Figma: `WhoOwesSummary` (COMPONENT)
 *
 * Per the Figma CSS: a 16px-gap column, NOT a card —
 *   SegmentedControl(2)  the owed-to-me / I-owe filter
 *   Totals               a 40px-gap row of two columns, each a `Mobile/Caption`
 *                        label over an AmountText(Medium)
 *
 * Both totals are always visible regardless of which segment is active: the
 * segment filters the LIST below, while the summary keeps both sides in view.
 * Seeing only the side you filtered to is how people forget what they owe.
 *
 * Both are labelled in full ("Owed to you" / "You owe") — the whole value of this
 * component is telling the two apart at a glance without decoding an arrow.
 */
"use client"

import { cn } from "@/lib/utils"
import { SegmentedControl } from "@/components/ui/segmented-control"
import { AmountText } from "@/components/money/amount-text"

export type DebtFilter = "owedToMe" | "iOwe"

export type WhoOwesSummaryProps = {
  /** Pre-formatted total owed TO the user. */
  owedToMe: string
  /** Pre-formatted total the user owes. */
  iOwe: string
  currency?: string
  /** Active filter for the list this summary heads. */
  filter?: DebtFilter
  onFilterChange?: (filter: DebtFilter) => void
  className?: string
}

const SEGMENTS = [
  { value: "owedToMe" as const, label: "Owed to me" },
  { value: "iOwe" as const, label: "I owe" },
]

function WhoOwesSummary({
  owedToMe,
  iOwe,
  currency = "₦",
  filter = "owedToMe",
  onFilterChange,
  className,
}: WhoOwesSummaryProps) {
  return (
    <div
      data-slot="who-owes-summary"
      className={cn("flex w-full flex-col items-start gap-4", className)}
    >
      {onFilterChange && (
        <SegmentedControl
          segments={SEGMENTS}
          value={filter}
          onValueChange={onFilterChange}
          label="Filter debts by direction"
        />
      )}

      <div className="flex items-start gap-10">
        <div className="flex flex-col items-start gap-1">
          <span className="text-caption text-text-muted">Owed to you</span>
          <AmountText
            amount={owedToMe}
            currency={currency}
            direction="in"
            size="md"
          />
        </div>
        <div className="flex flex-col items-start gap-1">
          <span className="text-caption text-text-muted">You owe</span>
          <AmountText
            amount={iOwe}
            currency={currency}
            direction="out"
            size="md"
          />
        </div>
      </div>
    </div>
  )
}

export { WhoOwesSummary }
