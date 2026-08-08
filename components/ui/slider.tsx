/**
 * Slider — Figma: `Slider` (COMPONENT_SET, 2 variants)
 *
 *   State = Default | Disabled
 *
 * Track `border`, fill `accent`, white thumb. Only for values where approximate
 * is fine — for money, use a Stepper or an Input, since a user dragging to
 * "about ₦30,000" is nobody's idea of a budget.
 */
"use client"

import { Slider as SliderPrimitive } from "@base-ui/react/slider"

import { cn } from "@/lib/utils"

export type SliderProps = SliderPrimitive.Root.Props & {
  /** Accessible name for the thumb. */
  label: string
}

function Slider({ className, label, ...props }: SliderProps) {
  return (
    <SliderPrimitive.Root data-slot="slider" {...props}>
      <SliderPrimitive.Control
        className={cn("flex w-full items-center py-2", className)}
      >
        <SliderPrimitive.Track className="h-1.5 w-full rounded-full bg-border">
          <SliderPrimitive.Indicator className="h-full rounded-full bg-accent" />
          <SliderPrimitive.Thumb
            aria-label={label}
            className={cn(
              "size-5 rounded-full border border-border bg-thumb shadow-sm",
              "focus-visible:outline-2 focus-visible:outline-offset-2 focus-visible:outline-focus-ring",
            )}
          />
        </SliderPrimitive.Track>
      </SliderPrimitive.Control>
    </SliderPrimitive.Root>
  )
}

export { Slider }
