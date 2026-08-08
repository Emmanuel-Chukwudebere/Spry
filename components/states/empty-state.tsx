/**
 * EmptyState — Figma: `EmptyState` (COMPONENT_SET, 4 variants)
 *
 *   Context = NoTxns | NoDebts | NoGoals | NoResults
 *
 * Per the Figma CSS: 32px/24px padding, 12px gap, no fill.
 *   IconWrap  56×56 `bg-elevated` circle holding a 26px glyph
 *   Title     `Mobile/Heading/H3` / `text`
 *   Body      `Mobile/Body/Base` / `text-muted`
 *   Action    a full-width Button(Primary, Medium)
 *
 * Every empty state names the next action rather than only reporting absence —
 * "log your first expense" beats "no data". NoResults is the exception: nothing
 * is broken and there's nothing to create, so it offers a way back instead.
 */
import * as React from "react"

import { cn } from "@/lib/utils"
import { Icon, type IconName } from "@/components/ui/icon"

export type EmptyContext = "noTxns" | "noDebts" | "noGoals" | "noResults"

export type EmptyStateProps = {
  context: EmptyContext
  /** Overrides the default copy. */
  title?: string
  body?: string
  /** Typically a Button. Rendered full-width, per Figma. */
  action?: React.ReactNode
  className?: string
}

const DEFAULTS: Record<
  EmptyContext,
  { icon: IconName; title: string; body: string }
> = {
  noTxns: {
    icon: "receipt-item",
    title: "No transactions yet",
    body: "Log your first expense or connect a source to get started.",
  },
  noDebts: {
    icon: "profile",
    title: "Nothing owed either way",
    body: "Track money you've lent or borrowed so nobody has to remember it.",
  },
  noGoals: {
    icon: "flag",
    title: "No goals set",
    body: "Name something you're saving for and Spry will project when you'll get there.",
  },
  noResults: {
    icon: "search-normal",
    title: "No matches",
    body: "Try a different search or clear your filters.",
  },
}

function EmptyState({
  context,
  title,
  body,
  action,
  className,
}: EmptyStateProps) {
  const defaults = DEFAULTS[context]

  return (
    <div
      data-slot="empty-state"
      data-context={context}
      className={cn(
        "flex flex-col items-center gap-3 px-6 py-8 text-center",
        className,
      )}
    >
      <span className="grid size-14 shrink-0 place-items-center rounded-full bg-bg-elevated text-text-faint">
        <Icon name={defaults.icon} className="size-6" />
      </span>
      <h2 className="text-h3 text-text">{title ?? defaults.title}</h2>
      <p className="text-body text-text-muted">{body ?? defaults.body}</p>
      {action && <div className="w-full [&>*]:w-full">{action}</div>}
    </div>
  )
}

export { EmptyState }
