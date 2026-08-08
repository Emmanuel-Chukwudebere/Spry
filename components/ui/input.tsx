/**
 * Input — Figma: `Input` (COMPONENT_SET, 15 variants)
 *
 *   Type  = Text | Amount | Search
 *   State = Default | Focus | Filled | Error | Disabled
 *
 * Focus / Filled / Disabled are real CSS states, not props — only `Error` needs
 * declaring, since validation drives it, and it is announced as well as shown
 * (`aria-invalid` + the helper text flips to the danger scale). Colour is never
 * the only error signal.
 *
 * `amount` renders tabular numerals and takes a currency affix via `leading`.
 * Amounts are integer minor units on the wire (kobo/cents); the client formats.
 */
"use client"

import * as React from "react"

import { cn } from "@/lib/utils"

export type InputProps = React.ComponentProps<"input"> & {
  /** Mirrors the Figma `Type` axis. */
  variant?: "text" | "amount" | "search"
  /** Visible field label. Omit only when an outer <label> already names it. */
  label?: string
  /** Helper or error copy under the field. */
  helperText?: string
  /** Flips the field + helper to the danger scale and sets aria-invalid. */
  error?: boolean
  /** Leading adornment (icon, or the currency symbol for `amount`). */
  leading?: React.ReactNode
  /** Trailing adornment (clear, reveal-password, unit…). */
  trailing?: React.ReactNode
}

function Input({
  className,
  variant = "text",
  type,
  label,
  helperText,
  error = false,
  leading,
  trailing,
  id,
  disabled,
  ...props
}: InputProps) {
  const generatedId = React.useId()
  const inputId = id ?? generatedId
  const helperId = `${inputId}-helper`

  return (
    <div
      data-slot="input-field"
      className={cn("flex flex-col gap-1.5", className)}
    >
      {label && (
        <label htmlFor={inputId} className="text-label text-text">
          {label}
        </label>
      )}

      <div
        data-slot="input-container"
        data-error={error || undefined}
        className={cn(
          "flex items-center gap-2 rounded-xl border border-border bg-bg-elevated px-3.5",
          "transition-colors duration-150",
          "focus-within:border-focus-ring focus-within:ring-2 focus-within:ring-focus-ring/25",
          "data-error:border-danger-border data-error:focus-within:border-danger-fill",
          "data-error:focus-within:ring-danger-fill/25",
          disabled && "cursor-not-allowed opacity-50",
        )}
      >
        {leading && (
          <span
            data-slot="input-leading"
            className="shrink-0 text-text-faint [&_svg]:size-[1.125rem]"
          >
            {leading}
          </span>
        )}

        <input
          data-slot="input"
          id={inputId}
          type={type ?? (variant === "search" ? "search" : "text")}
          inputMode={variant === "amount" ? "decimal" : undefined}
          // An amount field must not accept letters. `inputMode` only picks the
          // MOBILE keyboard — it does nothing on desktop and nothing against a
          // paste — so the field is also constrained here. Not `type="number"`:
          // that brings spinners, silently drops on some locales' separators,
          // and makes the value unreadable while partially typed.
          pattern={variant === "amount" ? "[0-9.,]*" : undefined}
          onBeforeInput={
            variant === "amount"
              ? (event) => {
                  const next = (event as unknown as { data: string | null }).data
                  // Digits, one decimal point, and thousands separators only.
                  if (next && /[^0-9.,]/.test(next)) event.preventDefault()
                }
              : undefined
          }
          disabled={disabled}
          aria-invalid={error || undefined}
          aria-describedby={helperText ? helperId : undefined}
          className={cn(
            "min-w-0 flex-1 border-0 bg-transparent py-3 text-body text-text outline-none",
            "placeholder:text-text-faint disabled:cursor-not-allowed",
            // Kill the WebKit search chrome — we supply our own affordances.
            "[&::-webkit-search-cancel-button]:hidden [&::-webkit-search-decoration]:hidden",
            variant === "amount" && "text-amount tabular-nums",
          )}
          {...props}
        />

        {trailing && (
          <span
            data-slot="input-trailing"
            className="shrink-0 text-text-faint [&_svg]:size-[1.125rem]"
          >
            {trailing}
          </span>
        )}
      </div>

      {helperText && (
        <p
          id={helperId}
          data-slot="input-helper"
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

export { Input }
