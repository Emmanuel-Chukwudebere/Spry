/**
 * Card — Figma: `Card` (COMPONENT_SET, 3 variants)
 *
 *   Variant = Flat | Elevated | Glass
 *
 * Structure, per the Figma CSS: an outer shell (radius 16, `bg-elevated`) wraps
 * an inner `Content` pane (16px padding, 8px gap) that carries the actual
 * surface. That double layer is what gives Flat its hairline edge without a
 * border — the shell shows through as a 0px-inset rim — and it is what makes
 * Glass work: the shell goes fully transparent and only Content stays
 * translucent.
 *
 *   Flat      shell bg-elevated · content surface
 *   Elevated  shell bg-elevated · content surface · shadow 0 4px 16px rgb/8%
 *   Glass     shell transparent · content surface @ 70% + backdrop blur
 *
 * The base surface for every Tier-2 composite (StatCard, GoalCard…). Reserve
 * Glass for content floating over something worth seeing through; on an opaque
 * page it only costs contrast.
 */
import * as React from "react"
import { cva, type VariantProps } from "class-variance-authority"

import { cn } from "@/lib/utils"

const cardVariants = cva("overflow-hidden rounded-2xl", {
  variants: {
    variant: {
      flat: "bg-bg-elevated",
      elevated: "bg-bg-elevated shadow-card",
      // Shell is transparent; the Content pane carries the translucency.
      glass: "bg-transparent",
    },
  },
  defaultVariants: {
    variant: "flat",
  },
})

const contentVariants = cva("flex h-full flex-col items-start gap-2 p-4", {
  variants: {
    variant: {
      flat: "bg-surface",
      elevated: "bg-surface",
      // The same liquid-glass material as BottomNav and the Composer, so a
      // glass card reads as the same substance rather than a similar-looking one.
      glass: "glass",
    },
  },
  defaultVariants: {
    variant: "flat",
  },
})

export type CardProps = React.ComponentProps<"div"> &
  VariantProps<typeof cardVariants> & {
    /** Escape hatch for the inner Content pane's classes. */
    contentClassName?: string
  }

function Card({
  className,
  contentClassName,
  variant = "flat",
  children,
  ...props
}: CardProps) {
  return (
    <div
      data-slot="card"
      className={cn(cardVariants({ variant }), className)}
      {...props}
    >
      <div
        data-slot="card-content-pane"
        className={cn(contentVariants({ variant }), contentClassName)}
      >
        {children}
      </div>
    </div>
  )
}

function CardHeader({ className, ...props }: React.ComponentProps<"div">) {
  return (
    <div
      data-slot="card-header"
      className={cn(
        "grid w-full auto-rows-min items-start gap-1 has-data-[slot=card-action]:grid-cols-[1fr_auto]",
        className,
      )}
      {...props}
    />
  )
}

function CardTitle({ className, ...props }: React.ComponentProps<"h3">) {
  return (
    <h3
      data-slot="card-title"
      className={cn("text-h4 text-text", className)}
      {...props}
    />
  )
}

function CardDescription({ className, ...props }: React.ComponentProps<"p">) {
  return (
    <p
      data-slot="card-description"
      className={cn("text-body-sm text-text-muted", className)}
      {...props}
    />
  )
}

/** Trailing control in a CardHeader (an IconButton, a Badge, a link). */
function CardAction({ className, ...props }: React.ComponentProps<"div">) {
  return (
    <div
      data-slot="card-action"
      className={cn(
        "col-start-2 row-span-2 row-start-1 self-start justify-self-end",
        className,
      )}
      {...props}
    />
  )
}

function CardContent({ className, ...props }: React.ComponentProps<"div">) {
  return (
    <div
      data-slot="card-content"
      className={cn("flex w-full flex-col gap-2", className)}
      {...props}
    />
  )
}

function CardFooter({ className, ...props }: React.ComponentProps<"div">) {
  return (
    <div
      data-slot="card-footer"
      className={cn("mt-auto flex w-full items-center gap-2", className)}
      {...props}
    />
  )
}

export {
  Card,
  CardHeader,
  CardFooter,
  CardTitle,
  CardAction,
  CardDescription,
  CardContent,
  cardVariants,
}
