/**
 * SheetShell — the bottom-sheet chrome shared by every Figma sheet.
 *
 * Figma draws the same shell on `Sheet`, `RecordPaymentSheet`, `AddDebtForm` and
 * `PaywallSheet`: radius 24, `bg-elevated`, `12px 20px 20px 20px` padding, a 16px
 * gap, a 40×4 `border-strong` grabber at radius 2, and a header row carrying a
 * title and a close control.
 *
 * Factored out rather than repeated four times, because the grabber is the
 * affordance that says "this drags away" — if one sheet's grabber sits 2px off,
 * the gesture stops looking like a system behaviour and starts looking like
 * decoration on one screen.
 *
 * This is the SURFACE only. It does not own dismissal, focus trapping or the
 * backdrop — compose it inside `Sheet` from `components/ui/sheet.tsx` for that,
 * which is built on the base-ui dialog and handles all three.
 */
import * as React from "react"

import { cn } from "@/lib/utils"
import { Icon } from "@/components/ui/icon"

export type SheetShellProps = {
  /** Omitted where the sheet leads with its own header block. */
  title?: string
  /**
   * Title size. Figma is not uniform here: RecordPaymentSheet and AddDebtForm use
   * `Heading/H4`, PaywallSheet uses `H3` — a paywall is announcing something, a
   * form is labelling itself. Defaults to H4, the commoner case.
   */
  titleSize?: "h3" | "h4"
  /** Renders the close control. Omit for a sheet dismissed only by gesture. */
  onClose?: () => void
  /** Slot before the title — the PaywallSheet's lock badge, for instance. */
  leading?: React.ReactNode
  children: React.ReactNode
  className?: string
}

function SheetShell({
  title,
  titleSize = "h4",
  onClose,
  leading,
  children,
  className,
}: SheetShellProps) {
  return (
    <div
      data-slot="sheet-shell"
      className={cn(
        "flex w-full flex-col items-start gap-4 rounded-t-3xl bg-bg-elevated",
        "px-5 pb-5 pt-3",
        className,
      )}
    >
      {/* The drag affordance. Decorative to a screen reader — the sheet's own
          dialog role and close control carry the semantics. */}
      <div aria-hidden className="flex w-full justify-center">
        <span className="h-1 w-10 rounded-sm bg-border-strong" />
      </div>

      {(title || onClose || leading) && (
        <div className="flex w-full items-center gap-2">
          {leading}
          {title && (
            <h2
              className={cn(
                "min-w-0 flex-1 text-text",
                titleSize === "h3" ? "text-h3" : "text-h4",
              )}
            >
              {title}
            </h2>
          )}
          {!title && <span className="flex-1" />}
          {onClose && (
            <button
              type="button"
              onClick={onClose}
              aria-label="Close"
              className={cn(
                "grid size-[1.125rem] shrink-0 place-items-center rounded-full",
                "text-text-muted transition-[color,transform] duration-(--duration-press) ease-out",
                "hover:text-text active:scale-[0.97]",
                "focus-visible:outline-2 focus-visible:outline-offset-2 focus-visible:outline-focus-ring",
              )}
            >
              <Icon name="close-circle" className="size-[1.125rem]" />
            </button>
          )}
        </div>
      )}

      {children}
    </div>
  )
}

export { SheetShell }
