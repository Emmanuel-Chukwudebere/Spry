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
import { MoneyFigure, formatKobo } from "@/components/money/money-figure"

export type BudgetState = "under" | "near" | "over"

export type BudgetBarProps = {
  category: string
  /**
   * Integer minor units — kobo. Same change, and for the same reason, as GoalCard: this
   * took pre-formatted `spent`/`limit` strings PLUS a separate `ratio`, so a caller could
   * print "₦18,000 / ₦30,000" beside a bar drawn at 90%. Two inputs describing one fact is
   * a bug waiting for a careless caller, and a budget bar that overstates spend is the
   * component asserting something false.
   *
   * `state` is still a prop rather than derived, and that is deliberate — where the
   * under/near/over thresholds sit is a product decision (is 85% "near"?), not arithmetic,
   * so it stays with the caller. The BAR, which is pure arithmetic, does not.
   */
  spentKobo: number
  limitKobo: number
  state?: BudgetState
  /**
   * ISO 4217 code and BCP 47 locale for the amounts. Default to the home market, so every
   * existing caller is unchanged.
   *
   * These exist because the amounts render through `MoneyFigure`, which formats them — a
   * component that formats money and cannot be told which currency it is does not fail, it
   * mislabels. A GBP ledger drawn with a ₦ is worse than one drawn with no symbol at all.
   */
  currency?: string
  locale?: string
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
  spentKobo,
  limitKobo,
  state,
  currency = "NGN",
  locale = "en-NG",
  className,
}: BudgetBarProps) {
  /* A zero or missing limit means "no budget set", which is a real state and must read as
     0% rather than NaN or Infinity. */
  const ratio = limitKobo > 0 ? spentKobo / limitKobo : 0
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
          <MoneyFigure
            kobo={spentKobo}
            currency={currency}
            locale={locale}
            className="text-text"
          />{" "}
          /{" "}
          <MoneyFigure kobo={limitKobo} currency={currency} locale={locale} />
        </span>
      </div>

      <div
        role="progressbar"
        aria-valuenow={Math.round(pct)}
        aria-valuemin={0}
        aria-valuemax={100}
        aria-label={`${category} budget: ${formatKobo(spentKobo, currency, locale)} of ${formatKobo(limitKobo, currency, locale)}, ${badge.label}`}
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
