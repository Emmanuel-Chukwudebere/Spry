/**
 * TxnRow — Figma: `TxnRow` (COMPONENT_SET, 4 variants)
 *
 *   State = Default | Pending | Transfer | Duplicate
 *
 * Per the Figma CSS this is TWO stacked rows inside a 12px-padded container,
 * not a single line:
 *
 *   Top    18px source glyph + `Mobile/Body/Large` merchant (flex-1)
 *   Meta   space-between: a CategoryChip on the left, and a right-aligned
 *          column holding AmountText(Medium) over a `Mobile/Caption` date
 *
 * The amount sits ABOVE the date, right-aligned — the figure is what a user
 * scans for, so it gets the stronger position.
 *
 * Transfer and Duplicate are de-emphasised AND labelled, because both mean "this
 * is real but must not be counted twice" — a self-transfer or a double-captured
 * receipt should never inflate a total, and the row has to say so rather than
 * merely look faded.
 */
import * as React from "react"

import { cn } from "@/lib/utils"
import { Badge } from "@/components/ui/badge"
import { AmountText, type AmountDirection } from "@/components/money/amount-text"
import { CategoryChip, type CategoryRank } from "@/components/money/category-chip"

export type TxnState = "default" | "pending" | "transfer" | "duplicate"

export type TxnRowProps = {
  merchant: string
  /** Pre-formatted, e.g. "Today, 2:30 PM". */
  date: string
  /** Pre-formatted magnitude. */
  amount: string
  currency?: string
  direction?: AmountDirection
  state?: TxnState
  category?: { name: string; icon?: React.ReactNode; rank?: CategoryRank }
  /** Capture-source glyph (sms / receipt / voice). */
  sourceIcon?: React.ReactNode
  className?: string
}

/** Rows excluded from totals say why, in words. */
const STATE_BADGE: Partial<
  Record<TxnState, { label: string; scale: "warning" | "neutral" | "info" }>
> = {
  pending: { label: "Pending", scale: "warning" },
  transfer: { label: "Transfer", scale: "neutral" },
  duplicate: { label: "Duplicate", scale: "info" },
}

function TxnRow({
  merchant,
  date,
  amount,
  currency,
  direction = "neutral",
  state = "default",
  category,
  sourceIcon,
  className,
}: TxnRowProps) {
  const badge = STATE_BADGE[state]
  const muted = state === "transfer" || state === "duplicate"

  return (
    <div
      data-slot="txn-row"
      data-state={state}
      className={cn("flex w-full items-center gap-3 p-3", className)}
    >
      <div className="flex min-w-0 flex-1 flex-col items-start gap-3">
        {/* Top: source glyph + merchant */}
        <div className="flex w-full min-w-0 items-center gap-2">
          {sourceIcon && (
            <span
              aria-hidden
              className="grid size-[1.125rem] shrink-0 place-items-center text-text-faint [&_svg]:size-[1.125rem]"
            >
              {sourceIcon}
            </span>
          )}
          <span
            className={cn(
              "min-w-0 flex-1 truncate text-body-lg",
              muted ? "text-text-faint" : "text-text",
            )}
          >
            {merchant}
          </span>
        </div>

        {/* Meta: category on the left, amount over date on the right */}
        <div className="flex w-full min-w-0 items-center justify-between gap-2">
          <div className="flex min-w-0 items-center gap-2">
            {category && (
              <CategoryChip
                name={category.name}
                icon={category.icon}
                rank={category.rank}
              />
            )}
            {badge && (
              <Badge scale={badge.scale} variant="subtle">
                {badge.label}
              </Badge>
            )}
          </div>

          <div className="flex shrink-0 flex-col items-end gap-2">
            <AmountText
              amount={amount}
              currency={currency}
              direction={direction}
              size="md"
              className={muted ? "text-text-faint" : undefined}
            />
            <span className="text-right text-caption text-text-muted">
              {date}
            </span>
          </div>
        </div>
      </div>
    </div>
  )
}

export { TxnRow }
