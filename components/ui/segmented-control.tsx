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
  const activeIndex = Math.max(
    0,
    segments.findIndex((s) => s.value === value),
  )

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
      // Grid so the travelling thumb can occupy one column exactly, the same
      // technique as BottomNav's active pill.
      className={cn(
        "relative grid w-full items-stretch gap-1 rounded-[0.625rem] bg-surface-3 p-1",
        className,
      )}
      style={{
        gridTemplateColumns: `repeat(${segments.length}, minmax(0, 1fr))`,
      }}
    >
      {/* ONE thumb that slides between segments, rather than each segment
          cross-fading its own fill. The selected pane is the same object moving
          — that is what makes the control read as a physical switch, and it also
          means the eye tracks where the selection went instead of noticing that
          one box got lighter while another got darker. 200ms, inside the
          dropdown/standard-UI range. */}
      <span
        aria-hidden
        className={cn(
          "pointer-events-none col-start-1 row-start-1 rounded-[0.5rem] bg-surface",
          "transition-transform duration-(--duration-base) ease-out",
          "motion-reduce:transition-none",
        )}
        style={{
          transform: `translateX(calc(${activeIndex} * (100% + 0.25rem)))`,
        }}
      />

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
            // Shares row 1 with the thumb, so the thumb sits behind the labels.
            style={{ gridColumnStart: index + 1, gridRowStart: 1 }}
            className={cn(
              // radius 8 per Figma, NOT rounded-lg (12px) — the segment's corner
              // has to read as tighter than the track's 10px, or the thumb looks
              // like it is bulging out of its groove.
              "relative z-10 flex items-center justify-center gap-2",
              "rounded-[0.5rem] px-4 py-2",
              // Colour only on the label; the fill is the travelling thumb.
              "text-label transition-colors duration-(--duration-fast) ease-out",
              "focus-visible:outline-2 focus-visible:-outline-offset-2 focus-visible:outline-focus-ring",
              "[&_svg]:size-[1.125rem] [&_svg]:shrink-0",
              selected ? "text-text" : "text-text-faint hover:text-text",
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
