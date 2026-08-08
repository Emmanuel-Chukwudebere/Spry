/**
 * Divider — Figma: `Divider` (COMPONENT_SET, 2 variants)
 *
 *   Orientation = Horizontal | Vertical
 *
 * Purely decorative, so it is hidden from the accessibility tree — a heading or
 * a landmark communicates structure to a screen reader far better than a rule.
 */
import { cn } from "@/lib/utils"

export type DividerProps = {
  orientation?: "horizontal" | "vertical"
  className?: string
}

function Divider({ orientation = "horizontal", className }: DividerProps) {
  return (
    <span
      role="presentation"
      aria-hidden
      data-slot="divider"
      className={cn(
        "block shrink-0 bg-border",
        orientation === "horizontal" ? "h-px w-full" : "h-full w-px",
        className,
      )}
    />
  )
}

export { Divider }
