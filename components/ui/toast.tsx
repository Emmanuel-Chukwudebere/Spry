/**
 * Toast — Figma: `Toast` (COMPONENT_SET, 4 variants)
 *
 *   Scale = Neutral | Success | Warning | Danger
 *
 * Per the Figma CSS: 12px/16px padding, radius 12, 10px gap, a `{scale}/surface`
 * fill with a 1px `{scale}/border`, an 18px leading icon, a `Mobile/Body/Small`
 * message that flexes to fill, and a 16px trailing close control.
 *
 * Rendered as a live region so it is announced, and it always carries an icon
 * plus text — a coloured strip that fades after four seconds is not a message a
 * user can rely on.
 *
 * Anything the user MUST act on belongs in a Sheet or an inline error, not here.
 */
import * as React from "react"
import { CheckCircle2, Info, TriangleAlert, X, XCircle } from "lucide-react"

import { cn } from "@/lib/utils"

export type ToastScale = "neutral" | "success" | "warning" | "danger"

export type ToastProps = {
  message: string
  scale?: ToastScale
  /** Trailing action, e.g. an Undo button. Rendered before the close control. */
  action?: React.ReactNode
  /** Shows the dismiss control. */
  onDismiss?: () => void
  className?: string
}

const SCALE: Record<ToastScale, { icon: React.ReactNode; className: string }> = {
  neutral: {
    icon: <Info />,
    className: "border-border bg-bg-elevated text-text",
  },
  success: {
    icon: <CheckCircle2 />,
    className: "border-success-border bg-success-surface text-success-text",
  },
  warning: {
    icon: <TriangleAlert />,
    className: "border-warning-border bg-warning-surface text-warning-text",
  },
  danger: {
    icon: <XCircle />,
    className: "border-danger-border bg-danger-surface text-danger-text",
  },
}

function Toast({
  message,
  scale = "neutral",
  action,
  onDismiss,
  className,
}: ToastProps) {
  const meta = SCALE[scale]

  return (
    <div
      data-slot="toast"
      data-scale={scale}
      role="status"
      aria-live="polite"
      className={cn(
        "flex items-center gap-2.5 rounded-xl border px-4 py-3 shadow-card",
        meta.className,
        className,
      )}
    >
      <span aria-hidden className="shrink-0 [&_svg]:size-[1.125rem]">
        {meta.icon}
      </span>

      <p className="min-w-0 flex-1 text-body-sm">{message}</p>

      {action && <div className="shrink-0">{action}</div>}

      {onDismiss && (
        <button
          type="button"
          onClick={onDismiss}
          className={cn(
            "grid size-4 shrink-0 place-items-center rounded-full",
            "transition-colors hover:bg-current/15",
            "focus-visible:outline-2 focus-visible:outline-offset-1 focus-visible:outline-focus-ring",
          )}
        >
          <X className="size-3.5" aria-hidden />
          <span className="sr-only">Dismiss</span>
        </button>
      )}
    </div>
  )
}

export { Toast }
