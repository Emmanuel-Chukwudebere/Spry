/**
 * Radio / RadioGroup — Figma: `Radio` (COMPONENT_SET, 3 variants)
 *
 *   State = Unselected | Selected | Disabled
 *
 * Per the Figma CSS: 8px row gap, a 20×20 pill `Ring` with a 1.5px border, and a
 * `Mobile/Body/Base` label that flexes to fill.
 *
 *   Unselected  bg-elevated · 1.5px border
 *   Selected    NO fill · 1.5px accent border · 10px accent dot
 *   Disabled    Unselected ring at opacity 0.5
 *
 * Selected dropping its fill is deliberate: the ring reads as an outline around
 * the dot rather than a filled chip, which is what distinguishes it from a
 * Checkbox at a glance.
 *
 * Radio for one-of-many where options need explaining; SegmentedControl for 2–4
 * short exclusive filters; Checkbox for any-of-many.
 */
"use client"

import * as React from "react"
import { Radio as RadioPrimitive } from "@base-ui/react/radio"
import { RadioGroup as RadioGroupPrimitive } from "@base-ui/react/radio-group"

import { cn } from "@/lib/utils"

export type RadioGroupProps = RadioGroupPrimitive.Props & {
  orientation?: "horizontal" | "vertical"
}

function RadioGroup({
  className,
  orientation = "vertical",
  ...props
}: RadioGroupProps) {
  return (
    <RadioGroupPrimitive
      data-slot="radio-group"
      className={cn(
        "flex gap-3",
        orientation === "vertical" ? "flex-col" : "flex-row flex-wrap",
        className,
      )}
      {...props}
    />
  )
}

export type RadioProps = RadioPrimitive.Root.Props & {
  label?: React.ReactNode
}

function Radio({ className, label, id, ...props }: RadioProps) {
  const generatedId = React.useId()
  const radioId = id ?? generatedId

  const control = (
    <RadioPrimitive.Root
      data-slot="radio"
      id={radioId}
      className={cn(
        "grid size-5 shrink-0 place-items-center rounded-full",
        // 1.5px per Figma, as rem — see the note in checkbox.tsx.
        "border-[0.09375rem] border-border bg-bg-elevated",
        "transition-[background-color,border-color] duration-150",
        // Selected drops the fill and tints the ring.
        "data-checked:border-accent data-checked:bg-transparent",
        "focus-visible:outline-2 focus-visible:outline-offset-2 focus-visible:outline-focus-ring",
        "disabled:cursor-not-allowed disabled:opacity-50",
        className,
      )}
      {...props}
    >
      <RadioPrimitive.Indicator className="size-2.5 rounded-full bg-accent" />
    </RadioPrimitive.Root>
  )

  if (!label) return control

  return (
    <div className="flex items-center gap-2">
      {control}
      <label htmlFor={radioId} className="flex-1 text-body text-text">
        {label}
      </label>
    </div>
  )
}

export { Radio, RadioGroup }
