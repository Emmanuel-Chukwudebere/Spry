/**
 * SelectTrigger — Figma: `Select Trigger` (COMPONENT_SET, 6 variants)
 *
 *   State = Default | Focus | Open | Filled | Error | Disabled
 *
 * Per the Figma CSS: a 6px-gap column (4px when Open).
 *   Label   `Mobile/Caption` / `text-muted` — note this is Caption, NOT the
 *           Label/Small that Input's label uses
 *   Field   48px tall, 12px padding, radius 12, `bg-elevated` fill, 1px border
 *           — `border` at rest, `focus-ring` when Focus OR Open
 *   Value   flex-1 `Mobile/Body/Large`; `text-faint` as a placeholder,
 *           `text` once Filled
 *   Chevron 18px chevron, rotating 180° when open
 *   Open    the Menu FLOATS over the content below
 *
 * The menu is absolutely positioned, not in flow. In flow it would push
 * everything under the trigger down by its own height on open and yank it back
 * on close — the page visibly jumps, and a user aiming at an option below has
 * the target move out from under their finger. An overlay never reflows the page.
 *
 * The trigger looks like an Input but is a button: it opens a list rather than
 * accepting typing, so it must not be a text field a screen reader invites the
 * user to type into.
 */
"use client"

import * as React from "react"

import { cn } from "@/lib/utils"
import { Icon } from "@/components/ui/icon"

export type SelectTriggerProps = Omit<
  React.ComponentProps<"button">,
  "children"
> & {
  label?: string
  /** Shown in `text-faint` when there is no value. */
  placeholder?: string
  /** The chosen value. Present ⇒ the Filled state. */
  value?: string
  /** Flips the field to the danger border and the helper to danger text. */
  error?: boolean
  helperText?: string
  /** Drives the Open state: rotates the chevron and tints the border. */
  open?: boolean
  /** The Menu, rendered beneath the field when `open`. */
  children?: React.ReactNode
}

function SelectTrigger({
  className,
  label,
  placeholder = "Select an option",
  value,
  error = false,
  helperText,
  open = false,
  disabled,
  id,
  children,
  ...props
}: SelectTriggerProps) {
  const generatedId = React.useId()
  const triggerId = id ?? generatedId
  const helperId = `${triggerId}-helper`

  return (
    <div
      data-slot="select-field"
      // `relative` is load-bearing: it is the containing block the floating menu
      // anchors to. Without it the menu's `absolute` resolves against the
      // viewport and the panel spans the whole window.
      className={cn("relative flex flex-col gap-1.5", className)}
    >
      {label && (
        <label htmlFor={triggerId} className="text-caption text-text-muted">
          {label}
        </label>
      )}

      <button
        type="button"
        id={triggerId}
        data-slot="select-trigger"
        aria-haspopup="listbox"
        aria-expanded={open}
        aria-invalid={error || undefined}
        aria-describedby={helperText ? helperId : undefined}
        disabled={disabled}
        className={cn(
          "flex h-12 w-full items-center gap-2 rounded-xl border bg-bg-elevated px-3",
          "transition-colors duration-(--duration-fast) ease-out",
          "focus-visible:outline-2 focus-visible:outline-offset-2 focus-visible:outline-focus-ring",
          "disabled:cursor-not-allowed disabled:opacity-50",
          error
            ? "border-danger-border"
            : open
              ? "border-focus-ring"
              : "border-border",
        )}
        {...props}
      >
        <span
          className={cn(
            "min-w-0 flex-1 truncate text-left text-body-lg",
            value ? "text-text" : "text-text-faint",
          )}
        >
          {value ?? placeholder}
        </span>
        <Icon
          name="arrow-down-2"
          className={cn(
            "size-[1.125rem] text-text-muted",
            "transition-transform duration-(--duration-base) ease-out",
            open && "rotate-180",
          )}
        />
      </button>

      {/* Floats: `absolute` inside the field's relative wrapper, so opening the
          menu never reflows the page beneath it. Scales from the TRIGGER edge,
          not its own centre, so it reads as unfolding out of the control. */}
      {open && (
        <div
          className={cn(
            "absolute left-0 right-0 top-full z-50 mt-1 origin-top",
            "motion-safe:animate-in motion-safe:fade-in motion-safe:zoom-in-95",
            "motion-safe:duration-200 motion-safe:ease-out",
          )}
        >
          {children}
        </div>
      )}

      {helperText && (
        <p
          id={helperId}
          className={cn(
            "text-caption",
            error ? "text-danger-text" : "text-text-muted",
          )}
        >
          {helperText}
        </p>
      )}
    </div>
  )
}

export { SelectTrigger }
