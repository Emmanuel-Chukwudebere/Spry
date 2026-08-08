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
import { cn } from "@/lib/utils"
import { Icon, type IconName } from "@/components/ui/icon"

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

/**
 * Per the Figma variants:
 *   Small   Mobile/Amount/Small · 14px icon · 4px gap
 *   Medium  Mobile/Amount/Base  · 16px icon · 4px gap
 *   Large   Mobile/Amount/Large · 20px icon · 6px gap
 *
 * Note `Large` is Amount/LARGE, not Amount/Hero — the hero style belongs to
 * BalanceHero, which reaches for it explicitly.
 */
const SIZE_STYLE: Record<NonNullable<AmountTextProps["size"]>, string> = {
  sm: "gap-1 text-amount-sm",
  md: "gap-1 text-amount",
  lg: "gap-1.5 text-amount-lg",
}

const ICON_SIZE: Record<NonNullable<AmountTextProps["size"]>, string> = {
  sm: "size-3.5",
  md: "size-4",
  lg: "size-5",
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

/** The Figma glyphs: money-recive for In, money-send for Out. */
const DIRECTION_ICON: Record<Exclude<AmountDirection, "neutral">, IconName> = {
  in: "money-recive",
  out: "money-send",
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
  return (
    <span
      data-slot="amount-text"
      data-direction={direction}
      className={cn(
        // Figma centres the icon against the figure rather than baseline-aligning
        // it, so the glyph reads as a unit with the number.
        "inline-flex items-center tabular-nums",
        SIZE_STYLE[size],
        // In reads heavier than Out — weight is a direction cue.
        direction === "in" && "font-semibold",
        // Numerals stay `text` in every Figma variant. A tint is opt-in
        // reinforcement only, never the signal.
        tint && direction === "in" ? "text-success-text" : "text-text",
        className,
      )}
    >
      {showIcon && direction !== "neutral" && (
        <Icon
          name={DIRECTION_ICON[direction]}
          className={cn("shrink-0", ICON_SIZE[size])}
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
