/**
 * DebtRow — Figma: `DebtRow` (COMPONENT_SET, 8 variants)
 *
 *   Direction = OwedToMe | IOwe
 *   Status    = Open | Partial | Settled | Overdue
 *
 * Per the Figma CSS: 12px padding, 12px gap, three columns —
 *   DirectionIcon  20px bulk/receive-square-2 (owed to me) or send-square
 *   Info           `Mobile/Body/Large` counterparty over a `Mobile/Caption`
 *                  due date
 *   Amount+Status  right-aligned column: AmountText over a Badge(Subtle)
 *
 * ── DIRECTION IS NEVER COLOUR ─────────────────────────────────────────────────
 * "They owe me" vs "I owe them" is carried by the icon AND an explicit label.
 * Getting this backwards is the worst failure this screen can have, so it is
 * never left to a hue a user might not perceive.
 *
 * Note the AmountText is `Direction=Neutral` in every Figma variant — the figure
 * takes NO sign and no arrow, because the row's own icon and label already say
 * which way the money goes. Doubling the cue on the number would imply the
 * outstanding balance itself is an inflow or an outflow, which it isn't.
 * ─────────────────────────────────────────────────────────────────────────────
 */
import * as React from "react"
import {
  ArrowDownToLine,
  ArrowUpFromLine,
  CheckSquare,
  Circle,
  PieChart,
  TriangleAlert,
} from "lucide-react"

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
  {
    label: string
    scale: "neutral" | "info" | "success" | "danger"
    icon: React.ReactNode
  }
> = {
  open: { label: "Open", scale: "neutral", icon: <Circle /> },
  partial: { label: "Part paid", scale: "info", icon: <PieChart /> },
  settled: { label: "Settled", scale: "success", icon: <CheckSquare /> },
  overdue: { label: "Overdue", scale: "danger", icon: <TriangleAlert /> },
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
      className={cn("flex w-full items-center gap-3 p-3", className)}
    >
      <span
        aria-hidden
        className="grid size-5 shrink-0 place-items-center text-text"
      >
        <Icon className="size-5" />
      </span>

      <div className="flex min-w-0 flex-1 flex-col items-start gap-1">
        <span className="w-full truncate text-body-lg text-text">
          {counterparty}
        </span>
        <div className="flex w-full min-w-0 items-center gap-2">
          {/* The direction, in words — the icon alone is not the signal. */}
          <span className="shrink-0 text-caption text-text-muted">
            {DIRECTION_LABEL[direction]}
          </span>
          {dueDate && (
            <span className="min-w-0 truncate text-caption text-text-muted">
              {dueDate}
            </span>
          )}
        </div>
      </div>

      <div className="flex shrink-0 flex-col items-end justify-center gap-1">
        {/* Neutral: the row's icon + label already carry the direction. */}
        <AmountText
          amount={outstanding}
          currency={currency}
          direction="neutral"
          size="md"
        />
        <Badge scale={badge.scale} variant="subtle">
          {badge.icon}
          {badge.label}
        </Badge>
      </div>
    </div>
  )
}

export { DebtRow }
