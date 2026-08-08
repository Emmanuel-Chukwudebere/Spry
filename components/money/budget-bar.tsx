/**
 * BudgetBar — Figma: `BudgetBar` (COMPONENT_SET, 3 variants)
 *
 *   State = Under | Near | Over
 *
 * Per the Figma CSS: a 240-wide column, 8px gap, NO card — it sits on whatever
 * surface hosts it.
 *   Header  space-between: `Mobile/Label/Large` category, and spent + limit as
 *           two `Mobile/Body/Small` runs (both `text-muted`)
 *   Track   8px at radius 4, `border`, with the fill tinted per state
 *   Badge   a real Badge(Subtle) WITH an icon, labelled in words
 *
 *   Under  fill `accent`        Badge Success  "Under budget"  tick-square
 *   Near   fill `warning-fill`  Badge Warning  "Nearly spent"  warning-2
 *   Over   fill `danger-fill`   Badge Danger   "Over budget"   close-circle
 *
 * Tint + icon + label, never tint alone: "over budget" has to survive greyscale,
 * colour blindness and a screen reader.
 */
import * as React from "react"
import { CheckSquare, TriangleAlert, XCircle } from "lucide-react"

import { cn } from "@/lib/utils"
import { Badge } from "@/components/ui/badge"

export type BudgetState = "under" | "near" | "over"

export type BudgetBarProps = {
  category: string
  /** Pre-formatted, e.g. "₦18,000". */
  spent: string
  /** Pre-formatted, e.g. "₦30,000". */
  limit: string
  /** 0–1. Values above 1 are clamped for the bar but still read as Over. */
  ratio: number
  state?: BudgetState
  className?: string
}

const FILL: Record<BudgetState, string> = {
  under: "bg-accent",
  near: "bg-warning-fill",
  over: "bg-danger-fill",
}

const BADGE: Record<
  BudgetState,
  {
    label: string
    scale: "success" | "warning" | "danger"
    icon: React.ReactNode
  }
> = {
  under: {
    label: "Under budget",
    scale: "success",
    icon: <CheckSquare />,
  },
  near: {
    label: "Nearly spent",
    scale: "warning",
    icon: <TriangleAlert />,
  },
  over: {
    label: "Over budget",
    scale: "danger",
    icon: <XCircle />,
  },
}

/** Derive the state from the ratio when the caller doesn't pass one. */
function deriveState(ratio: number): BudgetState {
  if (ratio > 1) return "over"
  if (ratio >= 0.8) return "near"
  return "under"
}

function BudgetBar({
  category,
  spent,
  limit,
  ratio,
  state,
  className,
}: BudgetBarProps) {
  const resolved = state ?? deriveState(ratio)
  const pct = Math.max(0, Math.min(1, ratio)) * 100
  const badge = BADGE[resolved]

  return (
    <div
      data-slot="budget-bar"
      data-state={resolved}
      className={cn("flex w-full flex-col items-start gap-2", className)}
    >
      <div className="flex w-full items-center justify-between gap-2">
        <span className="text-label-lg text-text">{category}</span>
        <span className="text-body-sm text-text-muted tabular-nums">
          {spent} / {limit}
        </span>
      </div>

      <div
        role="progressbar"
        aria-valuenow={Math.round(pct)}
        aria-valuemin={0}
        aria-valuemax={100}
        aria-label={`${category} budget: ${spent} of ${limit}, ${badge.label}`}
        className="h-2 w-full overflow-hidden rounded bg-border"
      >
        <span
          className={cn(
            "block h-full rounded transition-[width] duration-(--duration-slow) ease-out",
            "motion-reduce:transition-none",
            FILL[resolved],
          )}
          style={{ width: `${pct}%` }}
        />
      </div>

      <Badge scale={badge.scale} variant="subtle">
        {badge.icon}
        {badge.label}
      </Badge>
    </div>
  )
}

export { BudgetBar }
