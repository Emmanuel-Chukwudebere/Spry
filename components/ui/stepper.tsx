/**
 * Stepper / QuantityInput — Figma: `Stepper` (COMPONENT_SET, 4 variants)
 *
 *   State = Default | Min | Max | Disabled
 *
 * Bounded numeric input: −, value, +. Min/Max aren't props — they're derived
 * from `value` against the bounds, so the disabled control is always in sync
 * with the number beside it.
 */
"use client"

import { Minus, Plus } from "lucide-react"

import { cn } from "@/lib/utils"
import { IconButton } from "@/components/ui/icon-button"

export type StepperProps = {
  value: number
  onValueChange: (value: number) => void
  min?: number
  max?: number
  step?: number
  /** Accessible name, e.g. "Number of months". */
  label: string
  disabled?: boolean
  className?: string
}

function Stepper({
  value,
  onValueChange,
  min = 0,
  max = Number.MAX_SAFE_INTEGER,
  step = 1,
  label,
  disabled = false,
  className,
}: StepperProps) {
  const atMin = value <= min
  const atMax = value >= max

  return (
    <div
      data-slot="stepper"
      role="group"
      aria-label={label}
      className={cn(
        "inline-flex items-center gap-1 rounded-full border border-border bg-bg-elevated p-1",
        disabled && "opacity-50",
        className,
      )}
    >
      <IconButton
        variant="ghost"
        size="sm"
        label={`Decrease ${label}`}
        disabled={disabled || atMin}
        onClick={() => onValueChange(Math.max(min, value - step))}
      >
        <Minus />
      </IconButton>

      <output
        aria-live="polite"
        className="min-w-8 px-1 text-center text-amount text-text tabular-nums"
      >
        {value}
      </output>

      <IconButton
        variant="ghost"
        size="sm"
        label={`Increase ${label}`}
        disabled={disabled || atMax}
        onClick={() => onValueChange(Math.min(max, value + step))}
      >
        <Plus />
      </IconButton>
    </div>
  )
}

export { Stepper }
