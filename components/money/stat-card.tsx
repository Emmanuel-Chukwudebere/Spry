/**
 * StatCard / InsightCard — Figma: `StatCard` (COMPONENT_SET, 2 variants)
 *
 *   Type = Stat | Insight
 *
 * Both are a `bg-elevated` card at radius 16 with 16px padding — NOT the Card
 * primitive's shell-plus-Content structure. But their CONTENT is different, not
 * additive, which is the thing to get right:
 *
 *   Stat     6px gap. A header ROW — `Mobile/Caption` title (text-muted) with
 *            the caption beside it (text-faint) — over a `Mobile/Heading/H4`
 *            value. The caption belongs on the title's line, not under the
 *            number: "Total Spent · This week" is one label for one figure, and
 *            stacking it below made the card read as three separate facts.
 *            A number and its label. No sentence.
 *
 *   Insight  8px gap. A header row (16px twotone/magicpen + the word "Insight"
 *            in `accent`, 6px gap) → a `Mobile/Body/Large` coach line in `text`
 *            → an optional action, RIGHT-ALIGNED with an `accent` label and no
 *            fill. It reads as a link at the end of a sentence, which is what it
 *            is; a filled button there would compete with the sentence it is
 *            offering to explain.
 *            A SENTENCE and an action. No title, no value, no caption.
 *
 * So an Insight is not a Stat with a badge on top — it is a different card that
 * happens to share a shell. Modelled as two branches rather than one component
 * that grows a header, because conflating them produced a card showing a
 * headline number AND a sentence about a different number.
 *
 * The magicpen header is the one place a card admits a machine wrote the
 * sentence, which matters because a user should always be able to tell.
 */
import * as React from "react"

import { cn } from "@/lib/utils"
import { Icon } from "@/components/ui/icon"

const SHELL = "flex flex-col items-start rounded-2xl bg-bg-elevated p-4"

export type StatCardProps = {
  title: string
  /** Pre-formatted value, e.g. "₦84,200". */
  value: string
  caption?: string
  className?: string
}

/** A number and its label. */
function StatCard({ title, value, caption, className }: StatCardProps) {
  return (
    <div
      data-slot="stat-card"
      data-type="stat"
      className={cn(SHELL, "gap-1.5", className)}
    >
      <div className="flex w-full items-baseline gap-2">
        <p className="text-caption text-text-muted">{title}</p>
        {caption && <p className="text-caption text-text-faint">{caption}</p>}
      </div>
      <p className="w-full text-h4 text-text">{value}</p>
    </div>
  )
}

export type InsightCardProps = {
  /** The coach's sentence. `Mobile/Body/Large`. */
  children: React.ReactNode
  /** Label for the trailing link, e.g. "View details". */
  actionLabel?: string
  onAction?: () => void
  className?: string
}

/** A coach sentence and an action. */
function InsightCard({
  children,
  actionLabel,
  onAction,
  className,
}: InsightCardProps) {
  return (
    <div
      data-slot="insight-card"
      data-type="insight"
      className={cn(SHELL, "gap-2", className)}
    >
      <div className="flex items-center gap-1.5">
        <Icon name="magicpen" className="size-4 text-accent" />
        <span className="text-caption text-accent">Insight</span>
      </div>

      <p className="w-full text-body-lg text-text">{children}</p>

      {actionLabel && (
        <button
          type="button"
          onClick={onAction}
          // Right-aligned, unfilled: a link closing the sentence, per Figma.
          className={cn(
            "self-end rounded-lg text-label text-accent",
            "transition-[color,transform] duration-(--duration-press) ease-out",
            "hover:text-accent-hover active:scale-[0.97]",
            "focus-visible:outline-2 focus-visible:outline-offset-2 focus-visible:outline-focus-ring",
          )}
        >
          {actionLabel}
        </button>
      )}
    </div>
  )
}

export { StatCard, InsightCard }
