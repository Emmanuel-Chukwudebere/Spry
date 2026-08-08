/**
 * Checkbox — Figma: `Checkbox` (COMPONENT_SET, 4 variants)
 *
 *   State = Unchecked | Checked | Indeterminate | Disabled
 *
 * Per the Figma CSS: the row is 8px gap with a centred 20×20 `Box`; the label is
 * `Mobile/Body/Base` (not a Label style) and flexes to fill.
 *
 *   Unchecked      radius 4 · bg-elevated · 1.5px border
 *   Checked        radius 6 · accent fill · no border · 16px tick glyph
 *   Indeterminate  radius 4 · accent fill · no border · 16px dash glyph
 *   Disabled       Unchecked box at opacity 0.5
 *
 * The box is an explicit `size-5`, never auto-sized, and the tick is a real
 * glyph sized to fit. Indeterminate uses a dash — a distinct SHAPE rather than a
 * lighter tick — so the tri-state stays legible without colour.
 */
"use client"

import * as React from "react"
import { Checkbox as CheckboxPrimitive } from "@base-ui/react/checkbox"

import { cn } from "@/lib/utils"

/**
 * The tick, drawn rather than borrowed from the icon set.
 *
 * An icon glyph is the wrong tool here: Iconsax's `tick-square` draws its OWN
 * square, so nesting it inside the checkbox's box gave two concentric squares,
 * and its 1.5px stroke is too light to hold at 20px against a saturated fill.
 * This is a bare path with round caps and joins, sized and weighted to sit in a
 * 20px box — the mark reads as one confident stroke, which is what a tick is.
 *
 * `pathLength` normalises the path to 1 unit so the draw-on animation below can
 * use a dash array of 1 regardless of the actual geometry.
 */
function Tick({ className }: { className?: string }) {
  return (
    <svg
      viewBox="0 0 20 20"
      fill="none"
      aria-hidden
      className={className}
    >
      <path
        d="M5.5 10.5 L8.6 13.5 L14.5 7"
        stroke="currentColor"
        strokeWidth={2.4}
        strokeLinecap="round"
        strokeLinejoin="round"
        pathLength={1}
      />
    </svg>
  )
}

/** The indeterminate dash — same weight and caps as the tick. */
function Dash({ className }: { className?: string }) {
  return (
    <svg viewBox="0 0 20 20" fill="none" aria-hidden className={className}>
      <path
        d="M5.75 10 H14.25"
        stroke="currentColor"
        strokeWidth={2.4}
        strokeLinecap="round"
        pathLength={1}
      />
    </svg>
  )
}

export type CheckboxProps = CheckboxPrimitive.Root.Props & {
  label?: React.ReactNode
}

function Checkbox({ className, label, id, ...props }: CheckboxProps) {
  const generatedId = React.useId()
  const checkboxId = id ?? generatedId

  const control = (
    <CheckboxPrimitive.Root
      data-slot="checkbox"
      id={checkboxId}
      className={cn(
        "grid size-5 shrink-0 place-items-center rounded",
        "border-[1.5px] border-border bg-bg-elevated",
        "transition-[background-color,border-color] duration-(--duration-fast) ease-out",
        // The radius does NOT change between states. Figma's Checked variant is
        // drawn at 6 while the others are 4, but a box that changes shape as you
        // tick it draws the eye to the corner rather than the tick — so the 4 is
        // held throughout and only the fill and border change.
        "data-checked:border-transparent data-checked:bg-accent",
        "data-indeterminate:border-transparent data-indeterminate:bg-accent",
        "focus-visible:outline-2 focus-visible:outline-offset-2 focus-visible:outline-focus-ring",
        "disabled:cursor-not-allowed disabled:opacity-50",
        className,
      )}
      {...props}
    >
      <CheckboxPrimitive.Indicator
        className="grid size-full place-items-center text-on-accent"
        render={(indicatorProps, state) => (
          <span {...indicatorProps}>
            {/* A dash for the tri-state and a tick once checked — distinct
                SHAPES, so the three states are legible without colour.
                The tick draws itself on over 200ms rather than appearing whole,
                which reads as the box being ticked instead of the mark
                teleporting in. */}
            {state.indeterminate ? (
              <Dash className="size-full" />
            ) : (
              <Tick
                className={cn(
                  "size-full",
                  "motion-safe:[stroke-dasharray:1] motion-safe:[stroke-dashoffset:0]",
                  "motion-safe:animate-[tick-draw_200ms_var(--motion-ease-out)_forwards]",
                )}
              />
            )}
          </span>
        )}
      />
    </CheckboxPrimitive.Root>
  )

  if (!label) return control

  return (
    <div className="flex items-center gap-2">
      {control}
      <label htmlFor={checkboxId} className="flex-1 text-body text-text">
        {label}
      </label>
    </div>
  )
}

export { Checkbox }
