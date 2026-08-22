/**
 * CategoryChip — Figma: `CategoryChip` (COMPONENT_SET, 3 variants)
 *
 *   Rank = Primary | Secondary | Other
 *
 * COLOUR-CODED BY CATEGORY — rewritten 2026-08-14 on the user's instruction:
 * "why don't we use colours? categories should be colour coded", and then
 * "you don't need to put them in a pill, you can change the colour."
 *
 * The earlier version was monochrome-by-rank and this comment argued for it: "with
 * 20+ categories a hue each degrades into noise". That was wrong in both premises.
 * The palette is TEN hues, not twenty (see `CATEGORY_HUES`), and the noise it feared
 * comes from arbitrary colour, not from colour itself — hues ≥28° apart, held to one
 * saturation band, read as a system. Meanwhile monochrome-by-rank encoded the least
 * useful fact: rank is already legible from the amounts, while *which category* is
 * exactly what a glance needs.
 *
 * TWO PRESENTATIONS, and the default changed:
 *
 *   bare (default)  the glyph takes the category hue and the name sits in `text`.
 *                   No pill. A pill is a container, and a container implies a
 *                   control — on a row that is not tappable it was drawing a box
 *                   around information for no reason.
 *   pill            the tinted-container form, for when a chip sits on a busy
 *                   surface and needs its own ground: `-soft` fill, `-text` name.
 *
 * `-text` and not the raw hue for the name: the swatch clears 3:1, which is the
 * floor for a GLYPH, and fails 4.5:1 as small text. The ramp exists for exactly
 * this.
 */
import * as React from "react"
import { cn } from "@/lib/utils"
import { Icon } from "@/components/ui/icon"
import { categoryGlyph, type CategoryHue } from "@/lib/categories/icons"

export type CategoryRank = "primary" | "secondary" | "other"

export type CategoryChipProps = {
  name: string
  /**
   * Override the glyph. Normally OMIT this — the badge is derived from `name`
   * via `lib/categories/icons.ts`, so Transport gets a car and Groceries a
   * trolley without any caller choosing. Every chip previously showed the same
   * fallback wallet, which put a constant shape in the row's most scannable
   * position and taught the eye to skip it.
   *
   * Categories are user data, not a fixed enum, so the mapping is a keyword
   * matcher with a `tag` fallback rather than a closed lookup.
   */
  icon?: React.ReactNode
  /**
   * Kept for callers that still pass it, but it no longer changes the colour —
   * category identity does. Rank is already legible from the amounts beside the
   * chip, so spending a visual channel on it was waste.
   */
  rank?: CategoryRank
  /**
   * Override the hue. Normally OMIT — it is derived from `name`, so "Transport" is
   * teal everywhere it appears. Pass this only when a caller genuinely knows better
   * (a user-chosen colour, once that ships).
   */
  hue?: CategoryHue
  /**
   * Render only the glyph, with the name as its accessible name. For rows that
   * already show the category in their own text — the name still reaches a screen
   * reader but stops taking horizontal space.
   */
  badgeOnly?: boolean
  /**
   * `bare` (default) is the glyph in the category hue with the name in `text`, no
   * container. `pill` adds the `-soft` tinted ground, for a chip on a busy surface
   * that needs to hold together against it.
   */
  variant?: "bare" | "pill"
  /**
   * Fill the glyph's disc with the hue and invert the glyph, instead of colouring
   * the glyph itself. Higher-contrast, for a dense list where a 12px coloured
   * stroke is too quiet to scan.
   */
  filled?: boolean
  className?: string
}

/* Tailwind cannot build a class name from a runtime value — `text-cat-${hue}` is
   never emitted, because the scanner only sees complete literals in source. So every
   variant is written out. Verbose on purpose: the alternative is a safelist that
   silently drops a colour the first time someone forgets to update it.

   Also load-bearing: tailwind-merge parses ANY `text-*` class as a colour utility,
   so these must be real registered colours (they are — `--color-cat-*` in
   globals.css) or `cn()` strips them. */
const GLYPH: Record<CategoryHue, string> = {
  coral: "text-cat-coral",
  amber: "text-cat-amber",
  citron: "text-cat-citron",
  lime: "text-cat-lime",
  emerald: "text-cat-emerald",
  teal: "text-cat-teal",
  indigo: "text-cat-indigo",
  purple: "text-cat-purple",
  magenta: "text-cat-magenta",
  pink: "text-cat-pink",
}
const DISC: Record<CategoryHue, string> = {
  coral: "bg-cat-coral",
  amber: "bg-cat-amber",
  citron: "bg-cat-citron",
  lime: "bg-cat-lime",
  emerald: "bg-cat-emerald",
  teal: "bg-cat-teal",
  indigo: "bg-cat-indigo",
  purple: "bg-cat-purple",
  magenta: "bg-cat-magenta",
  pink: "bg-cat-pink",
}
const SOFT: Record<CategoryHue, string> = {
  coral: "bg-cat-coral-soft",
  amber: "bg-cat-amber-soft",
  citron: "bg-cat-citron-soft",
  lime: "bg-cat-lime-soft",
  emerald: "bg-cat-emerald-soft",
  teal: "bg-cat-teal-soft",
  indigo: "bg-cat-indigo-soft",
  purple: "bg-cat-purple-soft",
  magenta: "bg-cat-magenta-soft",
  pink: "bg-cat-pink-soft",
}
/* The name's colour inside a pill. `-text`, not the swatch: the swatch clears 3:1
   (the glyph floor) and fails 4.5:1 as small text. */
const LABEL: Record<CategoryHue, string> = {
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

function CategoryChip({
  name,
  icon,
  rank,
  hue,
  badgeOnly = false,
  variant = "bare",
  filled = false,
  className,
}: CategoryChipProps) {
  const glyph = categoryGlyph(name)
  /* `null` is a real, meaningful value here, not a missing one — the fallback
     category ("Other", or anything no rule matched) is deliberately UNCOLOURED. Any
     hue given to it would collide with a real category in the same donut, and "Other"
     is the absence of a category rather than one more of them. Neutral says that. */
  const tone = hue ?? glyph.hue

  const badge = (
    <span
      aria-hidden
      className={cn(
        "grid shrink-0 place-items-center",
        filled
          ? cn(
              "size-5 rounded-full text-on-accent [&_svg]:size-3",
              tone ? DISC[tone] : "bg-text-faint text-bg",
            )
          : cn("size-4 [&_svg]:size-4", tone ? GLYPH[tone] : "text-text-faint"),
      )}
    >
      {icon ?? <Icon name={glyph.icon} />}
    </span>
  )

  if (badgeOnly) {
    return (
      <span
        data-slot="category-chip"
        data-hue={tone ?? "none"}
        data-rank={rank}
        className={cn("inline-flex shrink-0", className)}
      >
        {badge}
        <span className="sr-only">{name}</span>
      </span>
    )
  }

  return (
    <span
      data-slot="category-chip"
      data-hue={tone ?? "none"}
      data-rank={rank}
      className={cn(
        "inline-flex w-fit shrink-0 items-center gap-1.5",
        variant === "pill" &&
          cn("rounded-full px-2.5 py-1.5", tone ? SOFT[tone] : "bg-bg-elevated"),
        className,
      )}
    >
      {badge}
      <span
        className={cn(
          "text-label-sm",
          variant === "pill" && tone ? LABEL[tone] : "text-text",
        )}
      >
        {name}
      </span>
    </span>
  )
}

export { CategoryChip }
