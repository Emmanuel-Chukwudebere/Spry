/**
 * Textarea — Figma: `Textarea` (COMPONENT_SET, 4 variants)
 *
 *   State = Default | Focus | Error | Disabled
 *
 * Like Input/Text but multi-line, with an optional character counter. The
 * counter is announced politely so a screen-reader user hears the remaining
 * budget without it interrupting typing.
 */
"use client"

import * as React from "react"

import { cn } from "@/lib/utils"

export type TextareaProps = React.ComponentProps<"textarea"> & {
  label?: string
  helperText?: string
  error?: boolean
  /** Show a `used/max` counter. Requires `maxLength`. */
  showCount?: boolean
}

function Textarea({
  className,
  label,
  helperText,
  error = false,
  showCount = false,
  maxLength,
  value,
  defaultValue,
  onChange,
  id,
  disabled,
  ...props
}: TextareaProps) {
  const generatedId = React.useId()
  const textareaId = id ?? generatedId
  const helperId = `${textareaId}-helper`

  // Track length for the counter without forcing the field to be controlled.
  const [length, setLength] = React.useState(
    String(value ?? defaultValue ?? "").length,
  )

  const handleChange = (event: React.ChangeEvent<HTMLTextAreaElement>) => {
    setLength(event.target.value.length)
    onChange?.(event)
  }

  const count = value !== undefined ? String(value).length : length

  return (
    <div
      data-slot="textarea-field"
      className={cn("flex flex-col gap-1.5", className)}
    >
      {label && (
        <label htmlFor={textareaId} className="text-label text-text">
          {label}
        </label>
      )}

      <div
        data-slot="textarea-container"
        data-error={error || undefined}
        className={cn(
          "rounded-xl border border-border bg-bg-elevated px-3.5 py-3",
          "transition-colors duration-150",
          "focus-within:border-focus-ring focus-within:ring-2 focus-within:ring-focus-ring/25",
          "data-error:border-danger-border data-error:focus-within:border-danger-fill",
          "data-error:focus-within:ring-danger-fill/25",
          disabled && "cursor-not-allowed opacity-50",
        )}
      >
        <textarea
          data-slot="textarea"
          id={textareaId}
          maxLength={maxLength}
          value={value}
          defaultValue={defaultValue}
          onChange={handleChange}
          disabled={disabled}
          aria-invalid={error || undefined}
          aria-describedby={helperText ? helperId : undefined}
          className={cn(
            "min-h-24 w-full resize-y border-0 bg-transparent text-body text-text outline-none",
            "placeholder:text-text-faint disabled:cursor-not-allowed",
          )}
          {...props}
        />
      </div>

      {(helperText || (showCount && maxLength)) && (
        <div className="flex items-baseline justify-between gap-3">
          {helperText ? (
            <p
              id={helperId}
              data-slot="textarea-helper"
              className={cn(
                "text-caption",
                error ? "text-danger-text" : "text-text-muted",
              )}
            >
              {helperText}
            </p>
          ) : (
            <span />
          )}
          {showCount && maxLength && (
            <p
              data-slot="textarea-count"
              aria-live="polite"
              className="shrink-0 text-caption text-text-faint tabular-nums"
            >
              {count}/{maxLength}
            </p>
          )}
        </div>
      )}
    </div>
  )
}

export { Textarea }
