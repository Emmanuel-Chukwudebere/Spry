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
import { Icon } from "@/components/ui/icon"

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
        // Figma's stroke is 1.5px. Written as a rem value because the bare px
        // arbitrary value was resolving to 0.8px — a hairline where the design
        // wants a visible edge.
        "border-[0.09375rem] border-border bg-bg-elevated",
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
        className="grid place-items-center text-on-accent"
        render={(indicatorProps, state) => (
          <span {...indicatorProps}>
            {/* Figma: twotone/minus for the tri-state, twotone/tick-square once
                checked — a distinct SHAPE, not a lighter tick, so the three
                states are legible without colour.

                tick-SQUARE is right here and nowhere else: the checkbox is the
                one square control in the system, so its tick matches its
                container. Every status badge uses tick-CIRCLE. */}
            {state.indeterminate ? (
              <Icon name="minus" className="size-4" />
            ) : (
              <Icon name="tick-square" className="size-4" />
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
