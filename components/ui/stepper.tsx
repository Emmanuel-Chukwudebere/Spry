/**
 * Stepper / QuantityInput — Figma: `Stepper` (COMPONENT_SET, 4 variants)
 *
 *   State = Default | Min | Max | Disabled
 *
 * Bounded numeric input: −, value, +. Min/Max aren't props — they're derived
 * from `value` against the bounds, so the dimmed control is always in sync with
 * the number beside it (Figma dims a bound-reached control to 0.4).
 *
 * MOTION: the value SLIDES in the direction of travel — up when incrementing,
 * down when decrementing — rather than swapping instantly. The direction is the
 * point: it confirms which way the number went, so a mis-tap is obvious
 * immediately. 160ms, and the outgoing digit leaves as the incoming one arrives,
 * so the row never looks empty.
 *
 * Digits are `tabular-nums`, so 9 → 10 doesn't shift the control's width.
 */
"use client"

import * as React from "react"

import { cn } from "@/lib/utils"
import { Icon } from "@/components/ui/icon"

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

  // Which way the number last moved, so the slide points the right way.
  const previous = React.useRef(value)
  const [direction, setDirection] = React.useState<"up" | "down">("up")
  React.useEffect(() => {
    if (value !== previous.current) {
      setDirection(value > previous.current ? "up" : "down")
      previous.current = value
    }
  }, [value])

  return (
    <div
      data-slot="stepper"
      role="group"
      aria-label={label}
      className={cn(
        "inline-flex items-center gap-3 rounded-full bg-bg-elevated p-1",
        disabled && "opacity-50",
        className,
      )}
    >
      <button
        type="button"
        aria-label={`Decrease ${label}`}
        disabled={disabled || atMin}
        onClick={() => onValueChange(Math.max(min, value - step))}
        className={cn(
          "grid size-9 shrink-0 place-items-center rounded-full",
          // A filled circle when live, per the reference; the bound-reached
          // state dims to 0.4 rather than disappearing, so the control's
          // position stays stable.
          "bg-surface-3 text-text",
          "transition-[opacity,transform,background-color] duration-(--duration-press) ease-out",
          "hover:bg-border-strong/40 active:scale-[0.97]",
          "focus-visible:outline-2 focus-visible:outline-offset-2 focus-visible:outline-focus-ring",
          "disabled:cursor-not-allowed disabled:opacity-40 disabled:hover:bg-surface-3",
        )}
      >
        <Icon name="minus" className="size-4" />
      </button>

      {/* `overflow-hidden` is what makes the slide read as a reel: the outgoing
          digit is clipped at the edge instead of drifting past the control. */}
      <output
        aria-live="polite"
        className="grid h-6 min-w-8 place-items-center overflow-hidden text-center"
      >
        <span
          // Keyed on the value so React remounts it, which restarts the
          // animation — a transition alone would not re-run on a repeat press.
          key={value}
          className={cn(
            "text-amount text-text tabular-nums",
            direction === "up"
              ? "motion-safe:animate-[stepper-up_160ms_var(--motion-ease-out)]"
              : "motion-safe:animate-[stepper-down_160ms_var(--motion-ease-out)]",
          )}
        >
          {value}
        </span>
      </output>

      <button
        type="button"
        aria-label={`Increase ${label}`}
        disabled={disabled || atMax}
        onClick={() => onValueChange(Math.min(max, value + step))}
        className={cn(
          "grid size-9 shrink-0 place-items-center rounded-full",
          // Outlined rather than filled, so + and − are distinguishable by shape
          // as well as glyph — they sit at opposite ends of the same control.
          "border border-border-strong text-text",
          "transition-[opacity,transform,background-color] duration-(--duration-press) ease-out",
          "hover:bg-surface-3 active:scale-[0.97]",
          "focus-visible:outline-2 focus-visible:outline-offset-2 focus-visible:outline-focus-ring",
          "disabled:cursor-not-allowed disabled:opacity-40 disabled:hover:bg-transparent",
        )}
      >
        <Icon name="add" className="size-4" />
      </button>
    </div>
  )
}

export { Stepper }
