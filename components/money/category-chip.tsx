/**
 * CategoryChip — Figma: `CategoryChip` (COMPONENT_SET, 3 variants)
 *
 *   Rank = Primary | Secondary | Other
 *
 * A category label with an icon badge. The badge is MONOCHROME by rank — blue
 * for the top category, Ink for the second, muted for the rest — cycling
 * through those three. Deliberately not a multicolour palette: with 20+
 * categories a colour-per-category degrades into noise, and rank is the only
 * thing worth encoding visually. The name always reads out in full.
 */
import * as React from "react"
import { Tag } from "lucide-react"

import { cn } from "@/lib/utils"

export type CategoryRank = "primary" | "secondary" | "other"

export type CategoryChipProps = {
  name: string
  /** Category glyph. Defaults to a generic tag. */
  icon?: React.ReactNode
  rank?: CategoryRank
  /**
   * Render only the icon badge, with the name as the badge's accessible name.
   * For rows (TxnRow) that already show the category in their own text — the
   * name still reaches a screen reader, but stops taking horizontal space.
   */
  badgeOnly?: boolean
  className?: string
}

const BADGE_TONE: Record<CategoryRank, string> = {
  primary: "bg-accent text-on-accent",
  secondary: "bg-ink text-on-ink",
  other: "bg-bg-elevated text-text-faint",
}

function CategoryChip({
  name,
  icon,
  rank = "other",
  badgeOnly = false,
  className,
}: CategoryChipProps) {
  const badge = (
    <span
      aria-hidden
      className={cn(
        "grid size-8 shrink-0 place-items-center rounded-full [&_svg]:size-4",
        BADGE_TONE[rank],
      )}
    >
      {icon ?? <Tag />}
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
      className={cn("inline-flex items-center gap-2", className)}
    >
      {badge}
      <span className="text-label text-text">{name}</span>
    </span>
  )
}

export { CategoryChip }
