/**
 * GoalCard — Figma: `GoalCard` (COMPONENT)
 *
 * A savings goal: name, progress bar, saved-of-target, and a projected date. The
 * projection is the point of the card — "on track for December" is actionable in
 * a way that a percentage is not.
 */
import { Check } from "lucide-react"

import { cn } from "@/lib/utils"
import { Card } from "@/components/ui/card"

export type GoalCardProps = {
  name: string
  /** Pre-formatted, e.g. "₦150,000 saved". */
  saved: string
  /** Pre-formatted, e.g. "of ₦250,000". */
  target: string
  /** 0–1. */
  ratio: number
  /** e.g. "On track — projected Dec 2026". */
  projectedDate?: string
  className?: string
}

function GoalCard({
  name,
  saved,
  target,
  ratio,
  projectedDate,
  className,
}: GoalCardProps) {
  const pct = Math.max(0, Math.min(1, ratio)) * 100

  return (
    <Card data-slot="goal-card" className={cn("gap-3", className)}>
      <div className="flex items-baseline justify-between gap-2">
        <p className="text-h4 text-text">{name}</p>
        <p className="text-label-sm text-text-muted tabular-nums">
          {Math.round(pct)}%
        </p>
      </div>

      <div
        role="progressbar"
        aria-valuenow={Math.round(pct)}
        aria-valuemin={0}
        aria-valuemax={100}
        aria-label={`${name}: ${saved} ${target}`}
        className="h-2.5 w-full overflow-hidden rounded-full bg-bg-elevated"
      >
        <span
          className="block h-full rounded-full bg-accent"
          style={{ width: `${pct}%` }}
        />
      </div>

      <p className="text-body-sm text-text-muted">
        <span className="text-text">{saved}</span> {target}
      </p>

      {projectedDate && (
        <p className="flex items-center gap-1.5 text-caption text-text-muted">
          <Check className="size-3.5 shrink-0 text-accent" aria-hidden />
          {projectedDate}
        </p>
      )}
    </Card>
  )
}

export { GoalCard }
