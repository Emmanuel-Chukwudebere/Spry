/**
 * SegmentedControl — Figma: `SegmentedControl` (COMPONENT_SET, 3 variants)
 *
 *   Segments = 2 | 3 | 4
 *
 * Per the Figma CSS: a `surface-3` track with 4px padding, 4px gap and radius 10;
 * each segment is 8px/16px padding at radius 8 with an 18px leading icon slot and
 * a `Mobile/Label/Base` label. The SELECTED segment fills `surface` and takes
 * `text`; the rest are transparent with `text-faint`.
 *
 * Single-select over 2–4 short, mutually-exclusive options — the Debts
 * owed-to-me / I-owe switch. Distinct from Tabs (which navigates between views)
 * and Radio (longer option lists that need explaining).
 *
 * Implemented as a real radiogroup so arrow keys move between segments and the
 * selection is announced — a row of buttons would give neither.
 */
"use client"

import * as React from "react"

import { cn } from "@/lib/utils"

export type Segment<T extends string> = {
  value: T
  label: string
  icon?: React.ReactNode
}

export type SegmentedControlProps<T extends string> = {
  segments: readonly Segment<T>[]
  value: T
  onValueChange: (value: T) => void
  /** Accessible name for the group. */
  label: string
  className?: string
}

function SegmentedControl<T extends string>({
  segments,
  value,
  onValueChange,
  label,
  className,
}: SegmentedControlProps<T>) {
  const refs = React.useRef<(HTMLButtonElement | null)[]>([])

  // Arrow keys move selection, matching native radiogroup behaviour.
  const handleKeyDown = (event: React.KeyboardEvent, index: number) => {
    const delta =
      event.key === "ArrowRight" || event.key === "ArrowDown"
        ? 1
        : event.key === "ArrowLeft" || event.key === "ArrowUp"
          ? -1
          : 0
    if (delta === 0) return
    event.preventDefault()
    const next = (index + delta + segments.length) % segments.length
    onValueChange(segments[next].value)
    refs.current[next]?.focus()
  }

  return (
    <div
      role="radiogroup"
      aria-label={label}
      data-slot="segmented-control"
      className={cn(
        "inline-flex w-full items-stretch gap-1 rounded-[0.625rem] bg-surface-3 p-1",
        className,
      )}
    >
      {segments.map((segment, index) => {
        const selected = segment.value === value
        return (
          <button
            key={segment.value}
            ref={(node) => {
              refs.current[index] = node
            }}
            type="button"
            role="radio"
            aria-checked={selected}
            // Only the selected segment is tabbable; arrows move within.
            tabIndex={selected ? 0 : -1}
            onClick={() => onValueChange(segment.value)}
            onKeyDown={(event) => handleKeyDown(event, index)}
            className={cn(
              "flex flex-1 items-center justify-center gap-2 rounded-lg px-4 py-2",
              "text-label transition-colors duration-150",
              "focus-visible:outline-2 focus-visible:outline-offset-2 focus-visible:outline-focus-ring",
              "[&_svg]:size-[1.125rem] [&_svg]:shrink-0",
              selected
                ? "bg-surface text-text"
                : "text-text-faint hover:text-text",
            )}
          >
            {segment.icon}
            {segment.label}
          </button>
        )
      })}
    </div>
  )
}

export { SegmentedControl }
