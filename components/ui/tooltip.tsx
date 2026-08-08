/**
 * Tooltip — Figma: `Tooltip` (COMPONENT_SET, 4 variants)
 *
 *   Placement = Top | Bottom | Left | Right
 *
 * Inverse surface (`text` fill on `bg` label) with a caret. Opens on hover AND
 * focus, so it is reachable by keyboard. Keep the copy terse — a tooltip is not
 * a place for anything a user must read to succeed, since it never appears on
 * touch devices.
 */
"use client"

import { Tooltip as TooltipPrimitive } from "@base-ui/react/tooltip"

import { cn } from "@/lib/utils"

function TooltipProvider({ ...props }: TooltipPrimitive.Provider.Props) {
  return <TooltipPrimitive.Provider delay={200} {...props} />
}

function Tooltip({ ...props }: TooltipPrimitive.Root.Props) {
  return <TooltipPrimitive.Root data-slot="tooltip" {...props} />
}

function TooltipTrigger({ ...props }: TooltipPrimitive.Trigger.Props) {
  return <TooltipPrimitive.Trigger data-slot="tooltip-trigger" {...props} />
}

export type TooltipContentProps = TooltipPrimitive.Popup.Props & {
  side?: "top" | "bottom" | "left" | "right"
  sideOffset?: number
}

function TooltipContent({
  className,
  side = "top",
  sideOffset = 8,
  children,
  ...props
}: TooltipContentProps) {
  return (
    <TooltipPrimitive.Portal>
      <TooltipPrimitive.Positioner side={side} sideOffset={sideOffset}>
        <TooltipPrimitive.Popup
          data-slot="tooltip-content"
          className={cn(
            // Figma: 6px/10px padding, radius 8, `text` fill, `bg` label.
            "z-50 rounded-lg bg-text px-2.5 py-1.5 text-caption text-bg",
            // Scale from the TRIGGER, not the centre — the tooltip should look
            // like it grew out of the thing it describes.
            "origin-(--transform-origin)",
            "transition-[opacity,transform] duration-(--duration-fast) ease-out",
            // Never from scale(0): nothing in the real world appears from
            // nothing. 0.97 keeps a visible shape throughout.
            "data-starting-style:scale-[0.97] data-starting-style:opacity-0",
            "data-ending-style:scale-[0.97] data-ending-style:opacity-0",
            // Once one tooltip is open, adjacent ones open instantly — the
            // initial delay has already done its job.
            "data-instant:duration-0",
            className,
          )}
          {...props}
        >
          <TooltipPrimitive.Arrow className="text-text">
            <svg width="10" height="5" viewBox="0 0 10 5" aria-hidden>
              <path d="M0 0 L5 5 L10 0 Z" fill="currentColor" />
            </svg>
          </TooltipPrimitive.Arrow>
          {children}
        </TooltipPrimitive.Popup>
      </TooltipPrimitive.Positioner>
    </TooltipPrimitive.Portal>
  )
}

export { Tooltip, TooltipProvider, TooltipTrigger, TooltipContent }
