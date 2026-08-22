/**
 * CategoryFigure — a money figure or percentage inside a sentence, tinted by the category it
 * belongs to.
 *
 * ── WHY THIS EXISTS ──
 * The user's reference for the Insights overview was prose, not a table: *"the ai overview
 * should be in text like this"*. What makes that reference work is that the FIGURES carry the
 * category's colour, so the sentence and the ring above it are visibly the same data:
 *
 *     Rent took ₦70,000 — 38% of everything you spent. Dining is up 18% on July,
 *          └ indigo ┘                                          └ coral ┘
 *     and Transport fell ₦9,000.
 *                        └ teal ┘
 *
 * This is the answer to *"not only for categories, you know, right? but not to make it a disco
 * room"* — the palette leaves the chip and the chart and lands in running text, but only on the
 * figures, and only where the figure genuinely belongs to a named category.
 *
 * ── WHAT I DELIBERATELY DID NOT COLOUR ──
 * Worth stating, because "apply the palette more widely" has an obvious wrong reading:
 *
 *   GoalCard          — one goal per card, so a hue distinguishes nothing. Goals get STATUS
 *                       colour (on track / behind), which is information; an identity hue
 *                       would be decoration.
 *   NudgeRow          — the DS already fixes the badge as plain `bg-elevated` and says colour
 *                       is reserved. Six tinted rows in a list is the disco room.
 *   BudgetBar         — its fill already encodes under/near/over. Status beats identity when
 *                       the whole point of the bar is whether you are in trouble.
 *   StatCard/InsightCard — a metric is not a category.
 *
 * The rule that decides it: **colour encodes identity only where two identities sit close
 * enough to be confused.** Adjacent ring arcs qualify. A single card does not.
 *
 * `-text` and not the raw hue: the swatch clears 3:1, which is the floor for a GLYPH, and
 * fails 4.5:1 as body text. This renders inside a sentence, so it is unambiguously text.
 */
import * as React from "react"
import { cn } from "@/lib/utils"
import { categoryGlyph, type CategoryHue } from "@/lib/categories/icons"

export type CategoryFigureProps = {
  /**
   * The category this figure belongs to, e.g. "Rent". Used to derive the hue — callers pass
   * the FACT, not the colour, exactly as with CategoryChip and TxnRow.
   */
  category: string
  /** Override the derived hue. Normally omit. */
  hue?: CategoryHue
  /** The figure itself, pre-formatted: "₦70,000", "38%", "₦9,000". */
  children: React.ReactNode
  className?: string
}

/* Tailwind cannot build a class name from a runtime value — `text-cat-${hue}-text` is never
   emitted, because the scanner only sees complete literals in source. So every variant is
   written out. Also load-bearing: tailwind-merge parses any `text-*` class as a colour
   utility and strips unregistered ones, so these must be real registered colours. */
const FIGURE: Record<CategoryHue, string> = {
  coral: "text-cat-coral-text",
  amber: "text-cat-amber-text",
  citron: "text-cat-citron-text",
  lime: "text-cat-lime-text",
  emerald: "text-cat-emerald-text",
  teal: "text-cat-teal-text",
  indigo: "text-cat-indigo-text",
  purple: "text-cat-purple-text",
  magenta: "text-cat-magenta-text",
  pink: "text-cat-pink-text",
}

function CategoryFigure({ category, hue, children, className }: CategoryFigureProps) {
  const tone = hue ?? categoryGlyph(category).hue

  return (
    <strong
      data-slot="category-figure"
      data-category={category}
      data-hue={tone ?? "none"}
      /* `<strong>` rather than `<span>`: the figure IS the important part of the sentence, and
         that is a semantic claim a screen reader should get too. The weight comes from the
         element's own default plus `font-semibold`, so the emphasis survives with colour off —
         the tint is never the only cue. */
      className={cn(
        "font-semibold tabular-nums",
        /* An uncategorised figure stays ink. Borrowing a hue would assert a category that the
           data does not have. */
        tone ? FIGURE[tone] : "text-text",
        className,
      )}
    >
      {children}
    </strong>
  )
}

export { CategoryFigure }
