/**
 * Tabs / TabItem — Figma: `TabItem` (COMPONENT_SET, 6 variants)
 *
 *   Variant = Underline | Pill
 *   State   = Default | Active | Disabled
 *
 * Per the Figma CSS:
 *   Underline  8px/4px padding, no radius, label `Mobile/Label/Large`, plus a
 *              2px-tall indicator bar (radius 2) that is transparent unless
 *              Active, where it fills `accent`.
 *   Pill       8px/16px padding, 999px radius, no indicator; Active fills
 *              `accent` and flips the label to `on-accent`.
 *
 * Label colour: Default `text-muted`, Active `text` (Underline) or `on-accent`
 * (Pill), Disabled `text-faint` + `opacity: 0.5` on the whole item.
 *
 * In-page navigation between sibling views. Not BottomNav (which moves between
 * app sections) and not SegmentedControl (which filters one view). Built on the
 * base-ui Tabs primitive, so roving focus and arrow keys come for free.
 */
"use client"

import * as React from "react"
import { Tabs as TabsPrimitive } from "@base-ui/react/tabs"

import { cn } from "@/lib/utils"

function Tabs({ className, ...props }: TabsPrimitive.Root.Props) {
  return (
    <TabsPrimitive.Root
      data-slot="tabs"
      className={cn("flex flex-col gap-4", className)}
      {...props}
    />
  )
}

export type TabListProps = TabsPrimitive.List.Props & {
  variant?: "underline" | "pill"
}

function TabList({ className, variant = "underline", ...props }: TabListProps) {
  return (
    <TabsPrimitive.List
      data-slot="tab-list"
      data-variant={variant}
      className={cn(
        "flex items-center",
        variant === "underline"
          ? "gap-4 border-b border-border"
          : "w-fit gap-1 rounded-full bg-bg-elevated p-1",
        className,
      )}
      {...props}
    />
  )
}

export type TabItemProps = TabsPrimitive.Tab.Props & {
  variant?: "underline" | "pill"
  /** Optional trailing count. */
  count?: number
}

function TabItem({
  className,
  variant = "underline",
  count,
  children,
  ...props
}: TabItemProps) {
  return (
    <TabsPrimitive.Tab
      data-slot="tab-item"
      data-variant={variant}
      className={cn(
        "group inline-flex text-label-lg transition-colors duration-150",
        "focus-visible:outline-2 focus-visible:outline-offset-2 focus-visible:outline-focus-ring",
        "disabled:cursor-not-allowed disabled:opacity-50",
        variant === "underline"
          ? [
              // Column so the 2px indicator sits under the label, per Figma.
              "-mb-px flex-col items-center gap-1 px-1 py-2",
              "text-text-muted hover:text-text data-selected:text-text",
              "data-disabled:text-text-faint",
            ]
          : [
              "items-center gap-1.5 rounded-full px-4 py-2",
              "text-text-muted hover:text-text",
              "data-selected:bg-accent data-selected:text-on-accent",
              "data-disabled:text-text-faint",
            ],
        className,
      )}
      {...props}
    >
      <span className="inline-flex items-center gap-1.5">
        {children}
        {count !== undefined && (
          <span className="text-caption tabular-nums">{count}</span>
        )}
      </span>

      {variant === "underline" && (
        // Always present so selecting a tab doesn't shift the row's height.
        <span
          aria-hidden
          className="h-0.5 w-full rounded-sm bg-transparent transition-colors group-data-selected:bg-accent"
        />
      )}
    </TabsPrimitive.Tab>
  )
}

function TabPanel({ className, ...props }: TabsPrimitive.Panel.Props) {
  return (
    <TabsPrimitive.Panel
      data-slot="tab-panel"
      className={cn("outline-none", className)}
      {...props}
    />
  )
}

export { Tabs, TabList, TabItem, TabPanel }
