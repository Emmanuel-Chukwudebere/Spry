/**
 * DebtRow — Figma: `DebtRow` (COMPONENT_SET, 8 variants)
 *
 *   Direction = OwedToMe | IOwe
 *   Status    = Open | Partial | Settled | Overdue
 *
 * ── DIRECTION IS NEVER COLOUR ─────────────────────────────────────────────────
 * "They owe me" vs "I owe them" is carried by an icon (receive / send) AND an
 * explicit label. Getting this backwards is the worst failure this screen can
 * have, so it is never left to a hue a user might not perceive.
 * ─────────────────────────────────────────────────────────────────────────────
 *
 * Status maps onto the Badge scales: Open→Neutral, Partial→Info,
 * Settled→Success, Overdue→Danger.
 */
import { ArrowDownToLine, ArrowUpFromLine } from "lucide-react"

import { cn } from "@/lib/utils"
import { Badge } from "@/components/ui/badge"
import { AmountText } from "@/components/money/amount-text"

export type DebtDirection = "owedToMe" | "iOwe"
export type DebtStatus = "open" | "partial" | "settled" | "overdue"

export type DebtRowProps = {
  counterparty: string
  /** Pre-formatted outstanding magnitude. */
  outstanding: string
  currency?: string
  direction: DebtDirection
  status: DebtStatus
  /** e.g. "Due Aug 15, 2026". */
  dueDate?: string
  className?: string
}

const DIRECTION_LABEL: Record<DebtDirection, string> = {
  owedToMe: "Owes you",
  iOwe: "You owe",
}

const STATUS: Record<
  DebtStatus,
  { label: string; scale: "neutral" | "info" | "success" | "danger" }
> = {
  open: { label: "Open", scale: "neutral" },
  partial: { label: "Part paid", scale: "info" },
  settled: { label: "Settled", scale: "success" },
  overdue: { label: "Overdue", scale: "danger" },
}

function DebtRow({
  counterparty,
  outstanding,
  currency = "₦",
  direction,
  status,
  dueDate,
  className,
}: DebtRowProps) {
  const Icon = direction === "owedToMe" ? ArrowDownToLine : ArrowUpFromLine
  const badge = STATUS[status]

  return (
    <div
      data-slot="debt-row"
      data-direction={direction}
      data-status={status}
      className={cn("flex items-center gap-3 py-3", className)}
    >
      <span
        aria-hidden
        className="grid size-9 shrink-0 place-items-center rounded-full bg-bg-elevated text-text"
      >
        <Icon className="size-4" />
      </span>

      <div className="flex min-w-0 flex-1 flex-col gap-0.5">
        <span className="truncate text-label text-text">{counterparty}</span>
        <div className="flex flex-wrap items-center gap-x-2 gap-y-1">
          {/* The direction, in words — the icon alone is not the signal. */}
          <span className="text-caption text-text-muted">
            {DIRECTION_LABEL[direction]}
          </span>
          {dueDate && (
            <span className="text-caption text-text-faint">{dueDate}</span>
          )}
          <Badge scale={badge.scale} variant="subtle">
            {badge.label}
          </Badge>
        </div>
      </div>

      <AmountText
        amount={outstanding}
        currency={currency}
        // Money direction follows the debt direction: inbound if they owe you.
        direction={direction === "owedToMe" ? "in" : "out"}
        size="md"
        className="shrink-0"
      />
    </div>
  )
}

export { DebtRow }
