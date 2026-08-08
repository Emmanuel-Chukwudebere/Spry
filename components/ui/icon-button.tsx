/**
 * IconButton — Figma: `IconButton` (COMPONENT_SET, 9 variants)
 *
 *   Style = Filled | Tonal | Ghost
 *   Size  = Small | Medium | Large
 *
 * Icon-only, so it MUST carry an accessible name: pass `label`, which renders a
 * visually-hidden span and sets `aria-label`. Use this only when the icon is
 * unambiguous — otherwise reach for Button with a text label.
 *
 * Filled covers both the blue-accent and the near-black Ink treatments (the
 * avatar / settings circle pattern) via `tone`.
 */
"use client"

import { Button as ButtonPrimitive } from "@base-ui/react/button"
import { cva, type VariantProps } from "class-variance-authority"

import { cn } from "@/lib/utils"

const iconButtonVariants = cva(
  [
    "inline-flex shrink-0 select-none items-center justify-center rounded-full",
    "border border-transparent",
    "transition-[background-color,border-color,color,opacity,transform]",
    "duration-(--duration-fast) ease-out",
    // Press feedback on pointer-down, same as Button.
    "active:scale-[0.97] active:duration-(--duration-press)",
    "outline-none focus-visible:outline-2 focus-visible:outline-offset-2 focus-visible:outline-focus-ring",
    "disabled:pointer-events-none disabled:opacity-50",
    "[&_svg]:pointer-events-none [&_svg]:shrink-0",
  ],
  {
    variants: {
      variant: {
        filled: "",
        tonal: "bg-bg-elevated text-text hover:bg-surface-3",
        ghost: "bg-transparent text-text hover:bg-bg-elevated",
      },
      /** Only meaningful for `filled`: which of the two solid fills to use. */
      tone: {
        accent: "",
        ink: "",
      },
      size: {
        sm: "size-8 [&_svg]:size-4",
        md: "size-10 [&_svg]:size-[1.125rem]",
        lg: "size-12 [&_svg]:size-5",
      },
    },
    compoundVariants: [
      {
        variant: "filled",
        tone: "accent",
        className:
          "bg-accent text-on-accent hover:bg-accent-hover active:bg-accent-press",
      },
      {
        variant: "filled",
        tone: "ink",
        className: "bg-ink text-on-ink hover:bg-ink-hover active:bg-ink-press",
      },
    ],
    defaultVariants: {
      variant: "filled",
      tone: "accent",
      size: "md",
    },
  },
)

export type IconButtonProps = ButtonPrimitive.Props &
  VariantProps<typeof iconButtonVariants> & {
    /** Accessible name. Required — an icon alone is not a label. */
    label: string
  }

function IconButton({
  className,
  variant,
  tone,
  size,
  label,
  children,
  ...props
}: IconButtonProps) {
  return (
    <ButtonPrimitive
      data-slot="icon-button"
      aria-label={label}
      className={cn(iconButtonVariants({ variant, tone, size }), className)}
      {...props}
    >
      {children}
      <span className="sr-only">{label}</span>
    </ButtonPrimitive>
  )
}

export { IconButton, iconButtonVariants }
