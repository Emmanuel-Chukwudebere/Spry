/**
 * TxnRow — Figma: `TxnRow` (COMPONENT_SET, 4 variants)
 *
 *   State = Default | Pending | Transfer | Duplicate
 *
 * A single transaction line: category badge, merchant + date, amount. Transfer
 * and Duplicate are de-emphasised (`text-faint`) AND labelled, because both mean
 * "this is real but must not be counted twice" — a self-transfer or a
 * double-captured receipt should never inflate a total, and the row has to say
 * so rather than merely look faded.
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
      className={cn(
        "flex items-center gap-3 py-3",
        muted && "opacity-70",
        className,
      )}
    >
      {category ? (
        // Badge only: the row's own text carries the merchant, and the category
        // name would compete with it for the same horizontal space.
        <CategoryChip
          name={category.name}
          icon={category.icon}
          rank={category.rank}
          badgeOnly
        />
      ) : (
        <span className="size-8 shrink-0 rounded-full bg-bg-elevated" />
      )}

      <div className="flex min-w-0 flex-1 flex-col gap-0.5">
        <div className="flex min-w-0 items-center gap-1.5">
          <span
            className={cn(
              // `min-w-0` on the flex child, or the truncate never engages and
              // the row pushes the amount off the edge instead.
              "min-w-0 truncate text-label",
              muted ? "text-text-faint" : "text-text",
            )}
          >
            {merchant}
          </span>
          {sourceIcon && (
            <span aria-hidden className="shrink-0 text-text-faint [&_svg]:size-3.5">
              {sourceIcon}
            </span>
          )}
        </div>
        <div className="flex min-w-0 items-center gap-2">
          <span className="shrink-0 text-caption text-text-muted">{date}</span>
          {badge && (
            <Badge scale={badge.scale} variant="subtle">
              {badge.label}
            </Badge>
          )}
        </div>
      </div>

      <AmountText
        amount={amount}
        currency={currency}
        direction={direction}
        size="md"
        className={cn("shrink-0", muted && "text-text-faint")}
      />
    </div>
  )
}

export { TxnRow }
