/**
 * Menu / MenuItem / ActionMenuItem / ContextMenu
 * Figma: `Menu`, `MenuItem` (4 variants), `ActionMenuItem` (4), `ContextMenu`
 *
 * Per the Figma CSS:
 *   Menu        `bg-elevated` surface, radius 12, 1px `border`, 8px vertical
 *               padding, hosting rows edge to edge
 *   MenuItem    12px/16px padding, 8px gap, 18px leading icon slot, a flex-1
 *               `Mobile/Body/Large` label. Hover fills `bg-elevated`; Selected
 *               adds a trailing tick; Disabled dims to 0.5.
 *   ActionMenuItem  the same row with a `Destructive` axis that flips the label
 *               and icon to `danger/text`.
 *
 * Two components, deliberately:
 *   MenuItem       for SELECTING a value (a Select's options) — Selected shows a
 *                  tick, because the row reflects state.
 *   ActionMenuItem for DOING something (rename, delete) — no tick, since an
 *                  action has no selected state to show.
 * Using the wrong one implies the wrong thing about what a tap will do.
 */
"use client"

import * as React from "react"

import { cn } from "@/lib/utils"
import { Icon, type IconName } from "@/components/ui/icon"

/** The floating surface that hosts menu rows. */
export type MenuProps = React.ComponentProps<"div">

function Menu({ className, ...props }: MenuProps) {
  return (
    <div
      data-slot="menu"
      role="menu"
      className={cn(
        "flex min-w-52 flex-col overflow-hidden rounded-xl border border-border",
        // No vertical padding: with it, the first row's hover fill stops short
        // of the top edge and reads as a stripe floating inside the panel. Rows
        // run edge to edge, and `overflow-hidden` clips them to the radius.
        "bg-bg-elevated shadow-card",
        className,
      )}
      {...props}
    />
  )
}

const ROW_BASE = [
  "flex w-full items-center gap-2 px-4 py-3 text-left",
  // Colour only, and fast: menu rows are hovered tens of times a day, so
  // anything more than a tint shift becomes noise. Hover is gated because touch
  // fires false hovers that leave a row stuck highlighted.
  "text-body-lg transition-colors duration-(--duration-fast) ease-out",
  "focus-visible:outline-2 focus-visible:-outline-offset-2 focus-visible:outline-focus-ring",
  "disabled:pointer-events-none disabled:opacity-50",
]

export type MenuItemProps = Omit<React.ComponentProps<"button">, "children"> & {
  children: React.ReactNode
  /** Leading glyph. */
  icon?: IconName
  /** Shows the trailing tick. For value selection, not for actions. */
  selected?: boolean
}

function MenuItem({
  className,
  children,
  icon,
  selected = false,
  ...props
}: MenuItemProps) {
  return (
    <button
      type="button"
      role="menuitemradio"
      aria-checked={selected}
      data-slot="menu-item"
      className={cn(
        ROW_BASE,
        // Figma fills the hover row `bg-elevated`; the surface already IS
        // bg-elevated, so the row steps one level further to stay distinct.
        "text-text hover:bg-surface-3",
        className,
      )}
      {...props}
    >
      {icon && <Icon name={icon} className="size-[1.125rem]" />}
      <span className="min-w-0 flex-1 truncate">{children}</span>
      {selected && (
        <Icon
          name="tick-circle"
          weight="bulk"
          className="size-[1.125rem] text-accent"
        />
      )}
    </button>
  )
}

export type ActionMenuItemProps = Omit<
  React.ComponentProps<"button">,
  "children"
> & {
  children: React.ReactNode
  icon?: IconName
  /** Flips the row to the danger scale. */
  destructive?: boolean
}

function ActionMenuItem({
  className,
  children,
  icon,
  destructive = false,
  ...props
}: ActionMenuItemProps) {
  return (
    <button
      type="button"
      role="menuitem"
      data-slot="action-menu-item"
      data-destructive={destructive || undefined}
      className={cn(
        ROW_BASE,
        destructive
          ? "text-danger-text hover:bg-danger-surface"
          : "text-text hover:bg-surface-3",
        className,
      )}
      {...props}
    >
      {icon && <Icon name={icon} className="size-[1.125rem]" />}
      <span className="min-w-0 flex-1 truncate">{children}</span>
    </button>
  )
}

/** Divider between menu groups. Matches the Figma ContextMenu's separator. */
function MenuSeparator({ className, ...props }: React.ComponentProps<"div">) {
  return (
    <div
      role="separator"
      aria-hidden
      data-slot="menu-separator"
      className={cn("my-2 h-px w-full bg-border", className)}
      {...props}
    />
  )
}

/**
 * ContextMenu — a Menu of ActionMenuItems, triggered from an IconButton(more).
 * Same surface as Menu; the distinction is what it contains, so this is a thin
 * alias that names the intent at the call site.
 */
function ContextMenu({ className, ...props }: MenuProps) {
  return <Menu data-slot="context-menu" className={className} {...props} />
}

export { Menu, MenuItem, ActionMenuItem, MenuSeparator, ContextMenu }
