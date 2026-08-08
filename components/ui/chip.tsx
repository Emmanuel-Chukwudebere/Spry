/**
 * Chip / Pill — Figma: `Chip` (COMPONENT_SET, 4 variants)
 *
 *   Style    = Assist | Filter | Input
 *   Selected = false | true
 *
 * Per the Figma CSS: `inline-flex`, 6px/12px padding, 4px gap, 999px radius, a
 * 14px icon box, label `Mobile/Label/Small`, and NO border on any variant.
 * Unselected is `bg-elevated`/`text`; Selected is `accent`/`on-accent`.
 *
 * `Input` chips are removable — the remove control is a real button with its own
 * accessible name, not a bare icon.
 */
"use client"

import * as React from "react"
import { cva, type VariantProps } from "class-variance-authority"

import { cn } from "@/lib/utils"
import { Icon } from "@/components/ui/icon"

const chipVariants = cva(
  [
    "inline-flex w-fit shrink-0 items-center gap-1 rounded-full px-3 py-1.5",
    "text-label-sm transition-colors duration-150",
    "[&_svg]:pointer-events-none [&_svg]:size-3.5 [&_svg]:shrink-0",
  ],
  {
    variants: {
      selected: {
        true: "bg-accent text-on-accent",
        false: "bg-bg-elevated text-text",
      },
      interactive: {
        true: "cursor-pointer",
        false: "",
      },
    },
    compoundVariants: [
      { interactive: true, selected: false, className: "hover:bg-surface-3" },
      { interactive: true, selected: true, className: "hover:bg-accent-hover" },
    ],
    defaultVariants: {
      selected: false,
      interactive: false,
    },
  },
)

export type ChipProps = Omit<React.ComponentProps<"span">, "onSelect"> &
  Omit<VariantProps<typeof chipVariants>, "interactive"> & {
    /** Mirrors the Figma `Style` axis. */
    variant?: "assist" | "filter" | "input"
    /** Leading icon. */
    icon?: React.ReactNode
    /** `input` chips only: fires when the remove control is activated. */
    onRemove?: () => void
    /** Makes a `filter` chip a real toggle button. */
    onSelect?: () => void
  }

function Chip({
  className,
  variant = "assist",
  selected = false,
  icon,
  onRemove,
  onSelect,
  children,
  ...props
}: ChipProps) {
  const interactive = Boolean(onSelect)

  const content = (
    <>
      {icon}
      <span>{children}</span>
      {variant === "input" && onRemove && (
        <button
          type="button"
          onClick={(event) => {
            event.stopPropagation()
            onRemove()
          }}
          className={cn(
            "-mr-0.5 ml-0.5 grid size-3.5 shrink-0 place-items-center rounded-full",
            "transition-colors hover:bg-current/15",
            "focus-visible:outline-2 focus-visible:outline-offset-1 focus-visible:outline-focus-ring",
          )}
        >
          <Icon name="close-circle" className="size-3.5" />
          <span className="sr-only">Remove {children}</span>
        </button>
      )}
    </>
  )

  // A filter chip toggles state, so it must be a button and expose aria-pressed.
  if (interactive) {
    return (
      <button
        type="button"
        data-slot="chip"
        aria-pressed={selected ?? false}
        onClick={onSelect}
        className={cn(
          chipVariants({ selected, interactive: true }),
          "focus-visible:outline-2 focus-visible:outline-offset-2 focus-visible:outline-focus-ring",
          className,
        )}
      >
        {content}
      </button>
    )
  }

  return (
    <span
      data-slot="chip"
      className={cn(chipVariants({ selected, interactive: false }), className)}
      {...props}
    >
      {content}
    </span>
  )
}

export { Chip, chipVariants }
