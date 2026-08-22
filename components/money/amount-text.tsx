/**
 * AmountText — Figma: `AmountText` (COMPONENT_SET, 9 variants)
 *
 *   Direction = In | Out | Neutral
 *   Size      = Small | Medium | Large
 *
 * ── THE MONEY RULE ────────────────────────────────────────────────────────────
 * Direction is signalled by the ICON — its glyph (money-recive / money-send) and
 * its colour — plus the weight of the figure. The NUMERALS themselves never
 * change colour: they stay `text` in every variant.
 *
 * There is no +/− sign character. Two reasons it was removed: a "+" and a "−"
 * are one pixel of difference at 13px and the commonest confusion in a
 * transaction list, and the minus sign competes with the currency symbol
 * immediately after it ("− ₦12,400" reads as punctuation soup). The arrow is
 * unambiguous at a glance and survives translation.
 *
 * Colour lives on the icon, not the number, which is what keeps the amount
 * legible in greyscale: the glyph still points the right way. Never move the
 * tint onto the figure.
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
  /** Render the direction arrow. On by default — it is the load-bearing cue. */
  showIcon?: boolean
  className?: string
}

/**
 * Per the Figma variants:
 *   Small   Mobile/Amount/Small · 14px icon · 4px gap
 *   Medium  Mobile/Amount/Base  · 16px icon · 4px gap
 *   Large   Mobile/Amount/Large · 20px icon · 6px gap
 *
 * `Large` is Amount/LARGE, not Amount/Hero — the hero style belongs to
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

/** The Figma glyphs: money-recive for In, money-send for Out. */
const DIRECTION_ICON: Record<Exclude<AmountDirection, "neutral">, IconName> = {
  in: "money-recive",
  out: "money-send",
}

/**
 * Colour sits HERE and only here. `success-text` for inbound, `text-muted` for
 * outbound — outbound is deliberately not red: money leaving is the normal case,
 * and painting every expense as an alert is what makes a finance app stressful.
 */
const ICON_TONE: Record<Exclude<AmountDirection, "neutral">, string> = {
  in: "text-success-text",
  out: "text-text-muted",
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
  showIcon = true,
  className,
}: AmountTextProps) {
  const directional = direction !== "neutral"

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
        // The numerals are always ink. The colour is on the icon.
        "text-text",
        className,
      )}
    >
      {showIcon && directional && (
        <Icon
          name={DIRECTION_ICON[direction]}
          className={cn(
            "shrink-0",
            ICON_SIZE[size],
            ICON_TONE[direction],
          )}
        />
      )}
      {directional && <span className="sr-only">{SR_LABEL[direction]}</span>}
      {/*
        `font-sans` is LOAD-BEARING, not styling. Every `text-amount-*` utility sets
        `font-family: var(--font-display)` (Syne), and Syne's ₦ gives the glyph a narrower
        advance than its crossbars actually draw — so the bars overrun into the first digit
        and "₦186,400" renders with a line struck through the 1. Measured in Figma: at 28px
        the symbol claims 21px of advance while needing roughly 29px of ink. Tracking cannot
        fix it (0 → 6% moved the run 59px → 62px against the ~8px needed).

        So the symbol is set in the BODY face and only the figure stays Syne. The two sit
        together because the affix is already a different weight and colour, and the eye
        reads a currency mark as a separate token anyway.

        Applies to any currency symbol, not just ₦ — but ₦ is the one that breaks, and it
        is the product's default.
      */}
      {currency && (
        <span className="font-sans font-normal text-text-muted">{currency}</span>
      )}
      <span>{amount}</span>
    </span>
  )
}

export { AmountText }
