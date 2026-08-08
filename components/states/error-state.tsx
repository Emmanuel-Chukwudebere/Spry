/**
 * ErrorState — Figma: `ErrorState` (COMPONENT)
 *
 * Per the Figma CSS: 32px/24px padding, 12px gap — the same shell as EmptyState.
 *   IconWrap  56×56 `danger-surface` circle with a 26px warning-2 glyph
 *   Title     `Mobile/Heading/H3` / `text`
 *   Body      `Mobile/Body/Base` / `text-muted`
 *   Action    a full-width Button(PRIMARY, Medium) — "Try again"
 *
 * Retry is a Primary button, not a quiet one: when a screen has failed, the way
 * out should be the most obvious thing on it.
 *
 * A failure is never framed as the user's fault, and the copy says the data is
 * safe — the most common fear when a finance app shows an error.
 */
import * as React from "react"
import { TriangleAlert } from "lucide-react"

import { cn } from "@/lib/utils"
import { Button } from "@/components/ui/button"

export type ErrorStateProps = {
  title?: string
  body?: string
  onRetry?: () => void
  /** Replaces the default retry button entirely. */
  action?: React.ReactNode
  className?: string
}

function ErrorState({
  title = "Something went wrong",
  body = "We could not load this. Check your connection and try again.",
  onRetry,
  action,
  className,
}: ErrorStateProps) {
  return (
    <div
      data-slot="error-state"
      role="alert"
      className={cn(
        "flex flex-col items-center gap-3 px-6 py-8 text-center",
        className,
      )}
    >
      <span
        aria-hidden
        className="grid size-14 shrink-0 place-items-center rounded-full bg-danger-surface text-danger-text [&_svg]:size-6"
      >
        <TriangleAlert />
      </span>
      <h2 className="text-h3 text-text">{title}</h2>
      <p className="text-body text-text-muted">{body}</p>

      {action ??
        (onRetry && (
          <div className="w-full [&>*]:w-full">
            <Button variant="primary" size="md" onClick={onRetry}>
              Try again
            </Button>
          </div>
        ))}
    </div>
  )
}

export { ErrorState }
