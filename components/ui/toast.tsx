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

import { cn } from "@/lib/utils"
import { Icon, type IconName } from "@/components/ui/icon"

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

const SCALE: Record<ToastScale, { icon: IconName; className: string }> = {
  neutral: {
    icon: "tick-circle",
    className: "border-border bg-bg-elevated text-text",
  },
  success: {
    icon: "tick-circle",
    className: "border-success-border bg-success-surface text-success-text",
  },
  warning: {
    icon: "warning-2",
    className: "border-warning-border bg-warning-surface text-warning-text",
  },
  danger: {
    icon: "close-circle",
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
      <Icon name={meta.icon} className="size-[1.125rem] shrink-0" />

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
          <Icon name="close-circle" className="size-4" />
          <span className="sr-only">Dismiss</span>
        </button>
      )}
    </div>
  )
}

export { Toast }
