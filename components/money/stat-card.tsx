/**
 * StatCard / InsightCard — Figma: `StatCard` (COMPONENT_SET, 2 variants)
 *
 *   Type = Stat | Insight
 *
 * Stat is a bare number with a caption. Insight adds a coach line and the
 * sparkle glyph — the one place a card announces that a machine wrote the
 * sentence, which matters because a user should always be able to tell.
 */
import * as React from "react"
import { Sparkles } from "lucide-react"

import { cn } from "@/lib/utils"
import { Card } from "@/components/ui/card"

export type StatCardProps = {
  title: string
  /** Pre-formatted value, e.g. "₦84,200". */
  value: string
  caption?: string
  /** Present ⇒ renders as an InsightCard (coach line + sparkle). */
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
  return (
    <Card
      data-slot="stat-card"
      data-type={insight ? "insight" : "stat"}
      className={cn("gap-3", className)}
    >
      <div className="flex flex-col gap-1">
        <p className="text-caption text-text-muted">{title}</p>
        <p className="text-amount-lg text-text">{value}</p>
        {caption && <p className="text-caption text-text-faint">{caption}</p>}
      </div>

      {insight && (
        <div className="flex items-start gap-2 rounded-xl bg-bg-elevated p-3">
          <span
            aria-hidden
            className="grid size-6 shrink-0 place-items-center rounded-full bg-accent text-on-accent"
          >
            <Sparkles className="size-3.5" />
          </span>
          <p className="text-body-sm text-text-muted">
            <span className="sr-only">Coach insight: </span>
            {insight}
          </p>
        </div>
      )}

      {action}
    </Card>
  )
}

export { StatCard }
