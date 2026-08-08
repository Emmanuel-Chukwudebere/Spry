/**
 * PaywallSheet — Figma: `PaywallSheet` (COMPONENT_SET, 6 variants)
 *
 *   Feature = tax | fx | leakDetection | projections | export | autoCapture
 *
 * Per the Figma CSS: the shared sheet shell (radius 24, `bg-elevated`,
 * 12/20/20/20 padding, 16px gap, 40×4 grabber), then
 *   Header  a 18px `bulk/lock` badge and a close control
 *   Title   `Mobile/Heading/H3` / `text` — the feature's name
 *   Body    `Mobile/Body/Base` / `text-muted`
 *   Ladder  two PriceTags side by side, 12px apart
 *   Action  a full-width Button(Primary, Medium) — "Upgrade"
 *
 * The `Feature` axis matches the backend's `feature` field exactly, because this
 * sheet is rendered straight from a 402's `{ upgrade_required, feature,
 * currentPlan, requiredPlan }` payload. The copy per feature lives here rather
 * than on the server: the API says WHAT is gated, the client says why it is worth
 * having.
 *
 * `requiredPlan` decides which tier is highlighted, so the sheet always points at
 * the cheapest plan that actually unlocks the thing the user just tried to do —
 * never at the most expensive one.
 */
"use client"

import { cn } from "@/lib/utils"
import { Button } from "@/components/ui/button"
import { Icon } from "@/components/ui/icon"
import { SheetShell } from "@/components/ui/sheet-shell"
import {
  PriceTag,
  type PriceCurrency,
  type PricePeriod,
  type PriceTier,
} from "@/components/money/price-tag"

/** Matches the backend's `feature` values. Do not rename without the API. */
export type GatedFeature =
  | "tax"
  | "fx"
  | "leakDetection"
  | "projections"
  | "export"
  | "autoCapture"

/**
 * Copy per gated feature. Each body says what the feature DOES, not that it is
 * locked — the lock badge already says that, and "unlock this feature" tells a
 * user nothing about whether they want it.
 */
const FEATURE_COPY: Record<GatedFeature, { title: string; body: string }> = {
  tax: {
    title: "Tax estimates",
    body: "See what you'll likely owe before it's due, based on what you've actually earned.",
  },
  fx: {
    title: "Multi-currency",
    body: "Track accounts in more than one currency, converted at the day's rate.",
  },
  leakDetection: {
    title: "Leak detection",
    body: "Spot the subscriptions and creeping charges quietly draining your month.",
  },
  projections: {
    title: "Projections",
    body: "See where this month lands before it ends, so there are no surprises.",
  },
  export: {
    title: "Export",
    body: "Take your data out as CSV whenever you want it.",
  },
  autoCapture: {
    title: "Automatic capture",
    body: "Let Spry read your alerts and log expenses without you typing them.",
  },
}

export type PaywallSheetProps = {
  feature: GatedFeature
  /** The tiers to show, cheapest first. Typically two. */
  tiers: {
    tier: PriceTier
    amountMinor: number
    currency: PriceCurrency
    period: PricePeriod
  }[]
  /** From the API payload — highlights the tier that unlocks this feature. */
  requiredPlan?: PriceTier
  onUpgrade?: () => void
  onClose?: () => void
  className?: string
}

function PaywallSheet({
  feature,
  tiers,
  requiredPlan,
  onUpgrade,
  onClose,
  className,
}: PaywallSheetProps) {
  const copy = FEATURE_COPY[feature]

  return (
    <SheetShell
      onClose={onClose}
      leading={
        // bulk weight and `accent`, both per Figma (the vectors are bound to the
        // accent variable). Blue rather than ink because the lock is an invitation
        // here, not a warning — it marks something available one step away, and a
        // dark lock reads as a barrier.
        <Icon name="lock" weight="bulk" className="size-[1.125rem] text-accent" />
      }
      className={cn(className)}
    >
      <div className="flex w-full flex-col gap-2">
        <h2 className="text-h3 text-text">{copy.title}</h2>
        <p className="text-body text-text-muted">{copy.body}</p>
      </div>

      <div className="flex w-full items-stretch gap-3">
        {tiers.map((t) => (
          <PriceTag
            key={t.tier}
            tier={t.tier}
            amountMinor={t.amountMinor}
            currency={t.currency}
            period={t.period}
            highlighted={t.tier === requiredPlan}
            className="flex-1"
          />
        ))}
      </div>

      <div className="w-full [&>*]:w-full">
        <Button variant="primary" size="md" onClick={onUpgrade}>
          Upgrade
        </Button>
      </div>
    </SheetShell>
  )
}

export { PaywallSheet, FEATURE_COPY }
