/**
 * PriceTag — Figma: `PriceTag` (COMPONENT_SET, 16 variants)
 *
 *   Tier     = Free | Plus | Pro | Premium
 *   Currency = NGN | USD
 *   Period   = Monthly | Annual
 *
 * Renders a tier's price in the geo ladder. Prices arrive as integer minor units
 * (kobo / cents) from `/api/pricing` and are formatted here, so a rounding error
 * can't creep in from the server side. Annual is 10× monthly (two months free),
 * and the card says so rather than making the user divide.
 */
import { cn } from "@/lib/utils"
import { Badge } from "@/components/ui/badge"

export type PriceTier = "free" | "plus" | "pro" | "premium"
export type PriceCurrency = "NGN" | "USD"
export type PricePeriod = "monthly" | "annual"

export type PriceTagProps = {
  tier: PriceTier
  /** Integer minor units — kobo for NGN, cents for USD. */
  amountMinor: number
  currency: PriceCurrency
  period: PricePeriod
  /** Marks the recommended tier. */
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
      className={cn("flex flex-col gap-1.5", className)}
    >
      <div className="flex items-center gap-2">
        <span className="text-overline text-text-muted">
          {TIER_LABEL[tier]}
        </span>
        {highlighted && (
          <Badge scale="info" variant="solid">
            Recommended
          </Badge>
        )}
      </div>

      <p className="flex items-baseline gap-1">
        <span className="text-amount-lg text-text">
          {free ? "Free" : `${SYMBOL[currency]}${formatMinor(amountMinor, currency)}`}
        </span>
        {!free && (
          <span className="text-caption text-text-muted">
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
