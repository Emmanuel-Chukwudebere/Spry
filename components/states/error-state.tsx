/**
 * ErrorState — Figma: `ErrorState` (COMPONENT)
 *
 * A failure a user can act on. Always offers a retry, and never blames the user:
 * a failed request is the system's problem to explain.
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
  body = "We couldn't load this just now. Your data is safe.",
  onRetry,
  action,
  className,
}: ErrorStateProps) {
  return (
    <div
      data-slot="error-state"
      role="alert"
      className={cn(
        "flex flex-col items-center gap-3 px-6 py-10 text-center",
        className,
      )}
    >
      <span
        aria-hidden
        className="grid size-14 place-items-center rounded-full bg-danger-surface text-danger-text [&_svg]:size-6"
      >
        <TriangleAlert />
      </span>
      <h2 className="text-h4 text-text">{title}</h2>
      <p className="max-w-xs text-body-sm text-text-muted">{body}</p>
      {action ??
        (onRetry && (
          <Button variant="ghost" size="sm" onClick={onRetry} className="mt-1">
            Try again
          </Button>
        ))}
    </div>
  )
}

export { ErrorState }
