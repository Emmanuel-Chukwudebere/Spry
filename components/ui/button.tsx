/**
 * Button — Figma: `Button` (COMPONENT_SET, 60 variants)
 *
 *   Style = Primary | Ink | Ghost | Quiet | Destructive
 *   Size  = Small | Medium | Large
 *   State = Default | Hover | Pressed | Disabled   (CSS states, not a prop)
 *
 * Values below are taken from the Figma variants' own CSS, not inferred:
 *
 *   Size   pad          gap   label text style
 *   SM     8px  16px    6px   Mobile/Label/Base   → .text-label
 *   MD     12px 24px    8px   Mobile/Label/Large  → .text-label-lg
 *   LG     16px 28px   10px   Mobile/Heading/H4   → .text-h4
 *
 *   Style        Default fill      Hover              Pressed
 *   Primary      accent            accent-hover       accent-press
 *   Ink          primary           primary-hover      primary-press
 *   Ghost        — (1px border)    bg-elevated        bg-elevated + border-strong
 *   Quiet        bg-elevated       bg-elevated        bg-elevated
 *   Destructive  danger-fill       danger-fill        danger-fill
 *
 * Disabled is `opacity: 0.5` on the whole control in every style — the fill does
 * NOT change. Radius is a 999px pill throughout.
 *
 * Primary is the ONE blue CTA — one per view. Reach for Ink, Quiet or Ghost for
 * everything else. Destructive never signals by colour alone: the label must say
 * what it destroys.
 */
"use client"

import { Button as ButtonPrimitive } from "@base-ui/react/button"
import { cva, type VariantProps } from "class-variance-authority"

import { cn } from "@/lib/utils"

const buttonVariants = cva(
  [
    "inline-flex shrink-0 select-none items-center justify-center",
    "rounded-full border border-transparent whitespace-nowrap",
    // Named properties, never `all`. Colour changes ride the base duration;
    // the press scale is faster so it lands under the finger.
    "transition-[background-color,border-color,color,opacity,transform]",
    "duration-(--duration-fast) ease-out",
    // Feedback on pointer-DOWN, not release: the control confirms it heard you.
    "active:scale-[0.97] active:duration-(--duration-press)",
    "outline-none focus-visible:outline-2 focus-visible:outline-offset-2 focus-visible:outline-focus-ring",
    // Figma's Disabled state is a flat 50% on the whole control.
    "disabled:pointer-events-none disabled:opacity-50",
    "[&_svg]:pointer-events-none [&_svg]:shrink-0",
  ],
  {
    variants: {
      variant: {
        primary:
          "bg-accent text-on-accent hover:bg-accent-hover active:bg-accent-press",
        ink: "bg-ink text-on-ink hover:bg-ink-hover active:bg-ink-press",
        // Ghost is transparent at rest and picks up a fill on hover; pressed
        // also darkens the border to border-strong.
        ghost:
          "border-border bg-transparent text-text hover:bg-bg-elevated active:border-border-strong active:bg-bg-elevated",
        // Quiet holds one fill across all three states — it is the recessive
        // option, so it does not compete for attention on hover.
        quiet: "bg-bg-elevated text-text",
        // Destructive holds its fill too; the label carries the weight.
        destructive: "bg-danger-fill text-danger-on-fill",
      },
      size: {
        sm: "gap-1.5 px-4 py-2 text-label",
        md: "gap-2 px-6 py-3 text-label-lg",
        lg: "gap-2.5 px-7 py-4 text-h4",
      },
    },
    defaultVariants: {
      variant: "primary",
      size: "md",
    },
  },
)

/** Icon box sizes per Figma: SM 16, MD 18, LG 20. */
const ICON_SIZE = {
  sm: "[&_svg]:size-4",
  md: "[&_svg]:size-[1.125rem]",
  lg: "[&_svg]:size-5",
} as const

export type ButtonProps = ButtonPrimitive.Props &
  VariantProps<typeof buttonVariants>

function Button({
  className,
  variant,
  size = "md",
  ...props
}: ButtonProps) {
  return (
    <ButtonPrimitive
      data-slot="button"
      className={cn(
        buttonVariants({ variant, size }),
        ICON_SIZE[size ?? "md"],
        className,
      )}
      {...props}
    />
  )
}

export { Button, buttonVariants }
