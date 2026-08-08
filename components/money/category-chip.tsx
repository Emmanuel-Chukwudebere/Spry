/**
 * CategoryChip — Figma: `CategoryChip` (COMPONENT_SET, 3 variants)
 *
 *   Rank = Primary | Secondary | Other
 *
 * Per the Figma CSS: an `inline-flex` pill — 6px/10px padding, 999px radius,
 * `bg-elevated` fill, 6px gap — holding a 20×20 round icon badge and a
 * `Mobile/Label/Small` name. The PILL is always `bg-elevated`; only the inner
 * BADGE changes with rank:
 *
 *   Primary    badge `accent`
 *   Secondary  badge `primary` (Ink)
 *   Other      badge `text-faint`
 *
 * Monochrome by rank, deliberately not a colour-per-category: with 20+
 * categories a hue each degrades into noise, and rank is the only thing worth
 * encoding visually. The name always reads out in full.
 */
import * as React from "react"
import { cn } from "@/lib/utils"
import { Icon } from "@/components/ui/icon"

export type CategoryRank = "primary" | "secondary" | "other"

export type CategoryChipProps = {
  name: string
  /** Category glyph, rendered at 12px inside the badge. */
  icon?: React.ReactNode
  rank?: CategoryRank
  /**
   * Render only the icon badge, with the name as its accessible name. For rows
   * that already show the category in their own text — the name still reaches a
   * screen reader but stops taking horizontal space.
   */
  badgeOnly?: boolean
  /**
   * The pill's fill.
   *
   * `default` is `bg-elevated`, which is what the standalone component uses. On a
   * surface that is ITSELF `bg-elevated` — the ProposalCard, a StatCard — that
   * fill disappears, so Figma overrides the chip there to `blue-100`. `tinted`
   * is that override, named rather than left to each caller to re-derive.
   */
  tone?: "default" | "tinted"
  className?: string
}

/** Only the inner badge is tinted; the surrounding pill never is. */
const BADGE_TONE: Record<CategoryRank, string> = {
  primary: "bg-accent text-on-accent",
  secondary: "bg-ink text-on-ink",
  other: "bg-text-faint text-bg",
}

function CategoryChip({
  name,
  icon,
  rank = "other",
  badgeOnly = false,
  tone = "default",
  className,
}: CategoryChipProps) {
  const badge = (
    <span
      aria-hidden
      className={cn(
        "grid size-5 shrink-0 place-items-center rounded-full [&_svg]:size-3",
        BADGE_TONE[rank],
      )}
    >
      {icon ?? <Icon name="wallet-add" className="size-3" />}
    </span>
  )

  if (badgeOnly) {
    return (
      <span
        data-slot="category-chip"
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
      data-rank={rank}
      className={cn(
        "inline-flex w-fit shrink-0 items-center gap-1.5 rounded-full px-2.5 py-1.5",
        tone === "tinted" ? "bg-info-border" : "bg-bg-elevated",
        className,
      )}
    >
      {badge}
      <span className="text-label-sm text-text">{name}</span>
    </span>
  )
}

export { CategoryChip }
