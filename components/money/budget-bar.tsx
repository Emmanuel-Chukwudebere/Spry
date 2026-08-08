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
 *   Under  fill `accent`        Badge Success  "Under budget"  tick-circle
 *   Near   fill `warning-fill`  Badge Warning  "Nearly spent"  warning-2
 *   Over   fill `danger-fill`   Badge Danger   "Over budget"   close-circle
 *
 * Tint + icon + label, never tint alone: "over budget" has to survive greyscale,
 * colour blindness and a screen reader.
 */
import { cn } from "@/lib/utils"
import { Badge } from "@/components/ui/badge"
import { Icon, type IconName } from "@/components/ui/icon"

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
  { label: string; scale: "success" | "warning" | "danger"; icon: IconName }
> = {
  under: { label: "Under budget", scale: "success", icon: "tick-circle" },
  near: { label: "Nearly spent", scale: "warning", icon: "warning-2" },
  over: { label: "Over budget", scale: "danger", icon: "close-circle" },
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
        {/* An amount style, not Body/Small: every figure in the product is Syne
            and tabular. Figma has these in Jakarta, but a row of budget numbers
            in a different face from the rest of the money reads as a foreign
            element. The spent figure takes `text` since it is the live value;
            the limit stays muted since it is the reference. */}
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
        <Icon name={badge.icon} className="size-3.5" />
        {badge.label}
      </Badge>
    </div>
  )
}

export { BudgetBar }
