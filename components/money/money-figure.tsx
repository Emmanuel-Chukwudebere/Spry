/**
 * MoneyFigure — renders a naira amount so the ₦ does not collide with the first digit.
 *
 * WHY THIS EXISTS. Every `text-amount-*` utility sets `font-family: var(--font-display)`
 * (Syne), and Syne's ₦ claims a narrower advance than its crossbars actually draw. Measured
 * in Figma at 28px: the symbol takes 21px of advance while needing about 29px of ink, so
 * the bars overrun into the numeral and "₦186,400" renders with a line struck through the
 * 1. Letter-spacing cannot fix it — 0 → 6% moved the run 59px → 62px against the ~8px
 * needed. The only fix is to set the SYMBOL in the body face and leave the FIGURE in Syne.
 *
 * `AmountText` already does this for the currency prop it renders itself. This component is
 * for the other five places that were passed a pre-formatted "₦150,000" string and set the
 * whole thing in Syne: GoalCard, BudgetBar, BalanceHero, Input's amount variant, Stepper.
 *
 * It takes MINOR UNITS (kobo), not a formatted string. Passing pre-formatted money is what
 * let GoalCard's progress bar disagree with its own numbers — if a component receives the
 * real value it cannot render a different one.
 */
import * as React from "react"
import { cn } from "@/lib/utils"

/* Nigerian amounts are quoted in whole naira in every consumer context, so kobo are
   dropped for display. They are still carried through the data layer as integers — this is
   a formatting choice, not a precision one.

   Currencies where the minor unit is spent day to day — pounds, euros, dollars — keep their
   two decimals, because "£12" for £12.40 is a different number to a person buying lunch.
   `maximumFractionDigits: 0` on GBP is not a rounding bug, it is a wrong answer. */
const NGN_LIKE = new Set(["NGN", "JPY", "KRW", "VND", "IDR", "CLP", "ISK", "UGX", "RWF"])

const formatters = new Map<string, Intl.NumberFormat>()

function formatterFor(currency: string, locale: string): Intl.NumberFormat {
  const key = `${locale}:${currency}`
  const cached = formatters.get(key)
  if (cached) return cached
  const made = new Intl.NumberFormat(locale, {
    style: "currency",
    currency,
    ...(NGN_LIKE.has(currency) ? { maximumFractionDigits: 0 } : {}),
  })
  formatters.set(key, made)
  return made
}

/**
 * Minor units → "₦150,000" / "£12.40". Exported because callers sometimes need the plain
 * string (aria labels, a screen reader's version of a split figure, test assertions).
 *
 * The parameter is still named `kobo` and NGN is still the default, so every existing caller
 * is unchanged. The currency became a parameter because the money layer has always been
 * multi-currency — `AmountText` already took one — and a display component that can only
 * render naira silently mislabels every other currency in the ledger as naira.
 */
export function formatKobo(kobo: number, currency = "NGN", locale = "en-NG"): string {
  return formatterFor(currency, locale).format(Math.round(kobo) / 100)
}

export type MoneyFigureProps = {
  /** Integer minor units — kobo for NGN, pence for GBP. Never a float, never a formatted string. */
  kobo: number
  /** ISO 4217 code. Defaults to NGN, the home market. */
  currency?: string
  /** BCP 47 tag used for grouping and symbol placement. Defaults to the NGN locale. */
  locale?: string
  /** Wrap in a `<span>` by default; pass a tag when the parent needs block layout. */
  as?: "span" | "div" | "p"
  className?: string
}

/**
 * Splits the formatted output at the first digit. `Intl` puts the symbol first for NGN, but
 * the split is done by SEARCHING for the first digit rather than assuming a fixed prefix
 * length, so a locale that emits "NGN 150,000" or a negative sign still works.
 */
function MoneyFigure({
  kobo,
  currency = "NGN",
  locale = "en-NG",
  as: Tag = "span",
  className,
}: MoneyFigureProps) {
  const text = formatKobo(kobo, currency, locale)
  const at = text.search(/\d/)
  const symbol = at > 0 ? text.slice(0, at) : ""
  const figure = at > 0 ? text.slice(at) : text

  return (
    <Tag data-slot="money-figure" className={cn("tabular-nums", className)}>
      {symbol && <span className="font-sans font-normal">{symbol}</span>}
      {figure}
    </Tag>
  )
}

export { MoneyFigure }
