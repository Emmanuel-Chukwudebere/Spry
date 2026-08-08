/**
 * StatCard / InsightCard — Figma: `StatCard` (COMPONENT_SET, 2 variants)
 *
 *   Type = Stat | Insight
 *
 * Per the Figma CSS both are a `bg-elevated` card at radius 16 with 16px padding
 * — NOT the Card primitive's shell-plus-Content structure.
 *
 *   Stat     6px gap · `Mobile/Caption` title (text-muted) · `Mobile/Heading/H4`
 *            value (text) · `Mobile/Caption` caption (text-faint)
 *   Insight  8px gap · a header row first: 16px magicpen glyph + the word
 *            "Insight" in `accent`, then the same title/value/caption
 *
 * That header is the one place a card admits a machine wrote the sentence, which
 * matters because a user should always be able to tell.
 */
import * as React from "react"
import { Sparkles } from "lucide-react"

import { cn } from "@/lib/utils"

export type StatCardProps = {
  title: string
  /** Pre-formatted value, e.g. "₦84,200". */
  value: string
  caption?: string
  /** Present ⇒ renders as an InsightCard: the coach header + this line. */
  insight?: string
  /** Optional action, typically a Button. */
  action?: React.ReactNode
  className?: string
}

function StatCard({
  title,
  value,
  caption,
  insight,
  action,
  className,
}: StatCardProps) {
  const isInsight = Boolean(insight)

  return (
    <div
      data-slot="stat-card"
      data-type={isInsight ? "insight" : "stat"}
      className={cn(
        "flex flex-col items-start rounded-2xl bg-bg-elevated p-4",
        isInsight ? "gap-2" : "gap-1.5",
        className,
      )}
    >
      {isInsight && (
        <div className="flex items-center gap-1.5">
          <Sparkles className="size-4 shrink-0 text-accent" aria-hidden />
          <span className="text-caption text-accent">Insight</span>
        </div>
      )}

      <p className="w-full text-caption text-text-muted">{title}</p>
      <p className="w-full text-h4 text-text">{value}</p>
      {caption && <p className="w-full text-caption text-text-faint">{caption}</p>}

      {insight && <p className="w-full text-body-sm text-text-muted">{insight}</p>}

      {action}
    </div>
  )
}

export { StatCard }
