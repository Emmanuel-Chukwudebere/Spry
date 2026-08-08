/**
 * BudgetBar — Figma: `BudgetBar` (COMPONENT_SET, 3 variants)
 *
 *   State = Under | Near | Over
 *
 * A category's spend against its limit. The fill tint steps accent → warning →
 * danger, but the state is ALSO named in a badge and the numbers are always
 * shown, so "over budget" survives greyscale, colourblindness, and a screen
 * reader. Tint + label, never tint alone.
 */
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
  { label: string; scale: "neutral" | "warning" | "danger" }
> = {
  under: { label: "On track", scale: "neutral" },
  near: { label: "Nearly spent", scale: "warning" },
  over: { label: "Over budget", scale: "danger" },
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
      className={cn("flex flex-col gap-2", className)}
    >
      <div className="flex items-baseline justify-between gap-2">
        <span className="text-label text-text">{category}</span>
        <span className="text-amount-sm text-text-muted">
          <span className="text-text">{spent}</span> / {limit}
        </span>
      </div>

      <div
        role="progressbar"
        aria-valuenow={Math.round(pct)}
        aria-valuemin={0}
        aria-valuemax={100}
        aria-label={`${category} budget: ${spent} of ${limit}, ${badge.label}`}
        className="h-2 w-full overflow-hidden rounded-full bg-border"
      >
        <span
          className={cn("block h-full rounded-full", FILL[resolved])}
          style={{ width: `${pct}%` }}
        />
      </div>

      <Badge scale={badge.scale} variant="subtle" className="self-start">
        {badge.label}
      </Badge>
    </div>
  )
}

export { BudgetBar }
