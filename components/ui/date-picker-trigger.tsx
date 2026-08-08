/**
 * DatePickerTrigger — Figma: `DatePicker Trigger` (COMPONENT_SET, 4 variants)
 *
 *   State = Default | Focus | Open | Disabled
 *
 * Per the Figma CSS: 48px tall, radius 12, `bg-elevated`, 12px padding, 8px gap,
 * an 18px `twotone/calendar` glyph, and a flex-1 `Mobile/Body/Large` value —
 * `text-faint` as a placeholder, `text` once filled. The border is `border` at
 * rest and `focus-ring` when Focus OR Open.
 *
 * Used by the AddDebtForm's due date and the tax year picker.
 *
 * The Calendar FLOATS over the content below rather than sitting in flow, for the
 * same reason as the select menu: in flow it shoves the rest of the form down on
 * open and drags it back on close, so the field a user was about to reach for
 * moves out from under their finger.
 */
"use client"

import * as React from "react"

import { cn } from "@/lib/utils"
import { Icon } from "@/components/ui/icon"
import { Calendar } from "@/components/ui/calendar"

export type DatePickerTriggerProps = {
  label?: string
  /** The chosen date. Absent shows the placeholder. */
  value?: Date
  onChange?: (date: Date) => void
  placeholder?: string
  helperText?: string
  error?: boolean
  disabled?: boolean
  minDate?: Date
  maxDate?: Date
  id?: string
  className?: string
}

function DatePickerTrigger({
  label,
  value,
  onChange,
  placeholder = "Select date",
  helperText,
  error = false,
  disabled = false,
  minDate,
  maxDate,
  id,
  className,
}: DatePickerTriggerProps) {
  const generatedId = React.useId()
  const triggerId = id ?? generatedId
  const helperId = `${triggerId}-helper`

  const [open, setOpen] = React.useState(false)
  // The month the calendar shows, which starts at the selection but then moves
  // independently as the user browses.
  const [month, setMonth] = React.useState(() => value ?? new Date())

  const formatted = value
    ? value.toLocaleDateString(undefined, {
        month: "short",
        day: "numeric",
        year: "numeric",
      })
    : null

  return (
    <div
      data-slot="date-picker-field"
      // The containing block for the floating calendar.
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
        data-slot="date-picker-trigger"
        aria-haspopup="dialog"
        aria-expanded={open}
        aria-invalid={error || undefined}
        aria-describedby={helperText ? helperId : undefined}
        disabled={disabled}
        onClick={() => setOpen((v) => !v)}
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
      >
        <Icon name="calendar" className="size-[1.125rem] text-text-muted" />
        <span
          className={cn(
            "min-w-0 flex-1 truncate text-left text-body-lg",
            formatted ? "text-text" : "text-text-faint",
          )}
        >
          {formatted ?? placeholder}
        </span>
      </button>

      {open && (
        <div
          className={cn(
            // `left-0` alone made the 300px calendar hang off the right of a
            // narrower trigger. `max-w-[min(...)]` clamps it to the viewport and
            // `origin-top-left` keeps the scale-in anchored to the field's
            // leading edge, so it reads as unfolding from the control.
            "absolute left-0 top-full z-50 mt-1 origin-top-left",
            "max-w-[min(18.75rem,calc(100vw-2rem))]",
            "motion-safe:animate-in motion-safe:fade-in motion-safe:zoom-in-95",
            "motion-safe:duration-200 motion-safe:ease-out",
          )}
        >
          <Calendar
            month={month}
            onMonthChange={setMonth}
            selected={value}
            minDate={minDate}
            maxDate={maxDate}
            onSelect={(day) => {
              onChange?.(day)
              // Close on pick: a single date is a complete answer, so keeping the
              // calendar open would leave the user to dismiss it themselves.
              setOpen(false)
            }}
          />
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

export { DatePickerTrigger }
