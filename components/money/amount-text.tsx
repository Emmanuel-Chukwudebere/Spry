/**
 * AmountText — Figma: `AmountText` (COMPONENT_SET, 9 variants)
 *
 *   Direction = In | Out | Neutral
 *   Size      = Small | Medium | Large(hero)
 *
 * ── THE MONEY RULE ────────────────────────────────────────────────────────────
 * Direction is signalled by THREE redundant cues: the sign (+/−), the weight
 * (In is semibold), and an icon (arrow in/out). Colour is NOT one of them — the
 * numerals stay `text`, always.
 *
 * Why: red/green is invisible to the ~8% of men with deuteranopia, carries the
 * opposite meaning in several of the markets Spry targets, and reads as
 * alarmist on a screen a user checks daily. A subtle `success-text` tint is
 * permitted as reinforcement, never as the sole cue — hence `tint` defaults off.
 * ─────────────────────────────────────────────────────────────────────────────
 *
 * `amount` arrives pre-formatted (the caller owns locale + minor units).
 */
import { ArrowDownLeft, ArrowUpRight } from "lucide-react"

import { cn } from "@/lib/utils"

export type AmountDirection = "in" | "out" | "neutral"

export type AmountTextProps = {
  /** Pre-formatted magnitude, e.g. "25,000". No sign, no currency. */
  amount: string
  /** Currency affix, e.g. "₦". */
  currency?: string
  direction?: AmountDirection
  size?: "sm" | "md" | "lg"
  /** Render the +/− sign. On by default — it is a load-bearing cue. */
  showSign?: boolean
  /** Render the direction arrow. On by default — also load-bearing. */
  showIcon?: boolean
  /**
   * Opt in to a subtle status tint as REINFORCEMENT. Never enable this as a
   * substitute for the sign and icon.
   */
  tint?: boolean
  className?: string
}

const SIZE_STYLE: Record<NonNullable<AmountTextProps["size"]>, string> = {
  sm: "text-amount-sm",
  md: "text-amount",
  lg: "text-amount-hero",
}

const ICON_SIZE: Record<NonNullable<AmountTextProps["size"]>, string> = {
  sm: "size-3.5",
  md: "size-4",
  lg: "size-6",
}

const SIGN: Record<AmountDirection, string> = {
  in: "+",
  out: "−", // U+2212 MINUS SIGN — aligns with digits, unlike a hyphen.
  neutral: "",
}

/** Spoken direction, so the cue survives when the icon is decorative. */
const SR_LABEL: Record<AmountDirection, string> = {
  in: "money in",
  out: "money out",
  neutral: "",
}

function AmountText({
  amount,
  currency,
  direction = "neutral",
  size = "md",
  showSign = true,
  showIcon = true,
  tint = false,
  className,
}: AmountTextProps) {
  const Icon = direction === "in" ? ArrowDownLeft : ArrowUpRight

  return (
    <span
      data-slot="amount-text"
      data-direction={direction}
      className={cn(
        "inline-flex items-baseline gap-1 tabular-nums",
        SIZE_STYLE[size],
        // In reads heavier than Out — weight is a direction cue.
        direction === "in" && "font-semibold",
        // Numerals stay ink unless a caller explicitly opts into reinforcement.
        tint && direction === "in" && "text-success-text",
        tint && direction === "out" && "text-text",
        !tint && "text-text",
        className,
      )}
    >
      {showIcon && direction !== "neutral" && (
        <Icon
          aria-hidden
          className={cn("self-center shrink-0", ICON_SIZE[size])}
        />
      )}
      {direction !== "neutral" && (
        <span className="sr-only">{SR_LABEL[direction]}</span>
      )}
      {showSign && direction !== "neutral" && (
        <span aria-hidden>{SIGN[direction]}</span>
      )}
      {currency && (
        <span className="text-text-muted font-normal">{currency}</span>
      )}
      <span>{amount}</span>
    </span>
  )
}

export { AmountText }
