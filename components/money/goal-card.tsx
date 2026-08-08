/**
 * GoalCard — Figma: `GoalCard` (COMPONENT)
 *
 * Per the Figma CSS: a `bg-elevated` card at radius 16, 16px padding, 10px gap.
 *   Name       `Mobile/Heading/H4` / `text`
 *   Progress   8px track at radius 4, `border-strong` — a DARKER track than
 *              BudgetBar's `border`, so the accent fill reads at a glance
 *   Amounts    space-between: saved (`text-muted`) and target (`text-faint`),
 *              both `Mobile/Body/Small`
 *   Nudge      14px tick-circle + `Mobile/Caption` projected date (`text-muted`)
 *
 * The projection is the point of the card — "on track for December" is actionable
 * in a way a percentage is not, which is why Figma shows no percentage here.
 */
import { cn } from "@/lib/utils"
import { Icon } from "@/components/ui/icon"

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
    <div
      data-slot="goal-card"
      className={cn(
        "flex flex-col items-start gap-2.5 rounded-2xl bg-bg-elevated p-4",
        className,
      )}
    >
      <p className="w-full text-h4 text-text">{name}</p>

      <div
        role="progressbar"
        aria-valuenow={Math.round(pct)}
        aria-valuemin={0}
        aria-valuemax={100}
        aria-label={`${name}: ${saved} ${target}`}
        className="h-2 w-full overflow-hidden rounded bg-border-strong"
      >
        <span
          className="block h-full rounded bg-accent transition-[width] duration-(--duration-slow) ease-out motion-reduce:transition-none"
          style={{ width: `${pct}%` }}
        />
      </div>

      {/* Amount styles, not Body/Small — every figure in the product is Syne and
          tabular. See the note in budget-bar.tsx. */}
      <div className="flex w-full items-center justify-between gap-2">
        <span className="text-amount-sm text-text">{saved}</span>
        <span className="text-amount-sm text-text-faint">{target}</span>
      </div>

      {projectedDate && (
        <p className="flex w-full items-center gap-1.5 text-caption text-text-muted">
          <Icon name="tick-circle" className="size-3.5" />
          {projectedDate}
        </p>
      )}
    </div>
  )
}

export { GoalCard }
