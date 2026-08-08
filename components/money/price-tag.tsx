/**
 * PriceTag — Figma: `PriceTag` (COMPONENT_SET, 16 variants)
 *
 *   Tier     = Free | Plus | Pro | Premium
 *   Currency = NGN | USD
 *   Period   = Monthly | Annual
 *
 * Per the Figma CSS: a 140-wide card — 16px padding, radius 16, `bg-elevated`
 * fill with a 1px `border`, 4px gap.
 *   Tier    `Mobile/Caption` / `text-muted`
 *   Price   a 4px-gap row: `Mobile/Heading/H3` amount (`text`) beside a
 *           `Mobile/Body/Small` period suffix (`text-faint`)
 *
 * Prices arrive as integer minor units (kobo / cents) from `/api/pricing` and are
 * formatted HERE, so a rounding error can't creep in server-side. Annual is 10×
 * monthly (two months free) and the card says so rather than making the user
 * divide.
 */
import { cn } from "@/lib/utils"

export type PriceTier = "free" | "plus" | "pro" | "premium"
export type PriceCurrency = "NGN" | "USD"
export type PricePeriod = "monthly" | "annual"

export type PriceTagProps = {
  tier: PriceTier
  /** Integer minor units — kobo for NGN, cents for USD. */
  amountMinor: number
  currency: PriceCurrency
  period: PricePeriod
  /** Marks the recommended tier with an accent border. */
  highlighted?: boolean
  className?: string
}

const SYMBOL: Record<PriceCurrency, string> = { NGN: "₦", USD: "$" }
const LOCALE: Record<PriceCurrency, string> = { NGN: "en-NG", USD: "en-US" }
const TIER_LABEL: Record<PriceTier, string> = {
  free: "Free",
  plus: "Plus",
  pro: "Pro",
  premium: "Premium",
}

/**
 * Minor units → a display string. Whole amounts drop the decimals (₦2,500 reads
 * better than ₦2,500.00 on a pricing card); fractional ones keep both places.
 */
function formatMinor(amountMinor: number, currency: PriceCurrency): string {
  const major = amountMinor / 100
  const whole = amountMinor % 100 === 0
  return new Intl.NumberFormat(LOCALE[currency], {
    minimumFractionDigits: whole ? 0 : 2,
    maximumFractionDigits: whole ? 0 : 2,
  }).format(major)
}

function PriceTag({
  tier,
  amountMinor,
  currency,
  period,
  highlighted = false,
  className,
}: PriceTagProps) {
  const free = amountMinor === 0

  return (
    <div
      data-slot="price-tag"
      data-tier={tier}
      className={cn(
        "flex flex-col items-start gap-1 rounded-2xl border bg-bg-elevated p-4",
        highlighted ? "border-accent" : "border-border",
        className,
      )}
    >
      <p className="w-full text-caption text-text-muted">{TIER_LABEL[tier]}</p>

      {/* `flex-wrap` + `min-w-0`: two of these sit side by side in the
          PaywallSheet, and at a phone width a long price plus its suffix
          overflowed the card rather than wrapping. The suffix drops below the
          figure instead of pushing it out of the sheet. */}
      <p className="flex min-w-0 flex-wrap items-baseline gap-x-1">
        <span className="text-h3 text-text tabular-nums">
          {free
            ? "Free"
            : `${SYMBOL[currency]}${formatMinor(amountMinor, currency)}`}
        </span>
        {!free && (
          <span className="text-body-sm text-text-faint">
            {period === "monthly" ? "/mo" : "/yr"}
          </span>
        )}
      </p>

      {!free && period === "annual" && (
        <p className="text-caption text-text-faint">Two months free</p>
      )}
    </div>
  )
}

export { PriceTag, formatMinor }
