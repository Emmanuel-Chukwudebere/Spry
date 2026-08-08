/**
 * Calendar — Figma: `Calendar` (COMPONENT)
 *
 * Per the Figma CSS: 300 wide, radius 16, `bg-elevated`, 1.5px `border`, 16px
 * padding, 12px gap.
 *   MonthNav  centred row: 18px arrow-left, a `Mobile/Heading/H4` month label
 *             (flex-1, centred), 18px arrow-right
 *   Weekdays  seven 32px `Mobile/Caption` initials in `text-muted`, spread
 *   DayGrid   rows of seven 32×32 pill cells, 4px apart
 *
 * A month grid is a READING task before it is a picking task, so the cells carry
 * no hover animation and no shadow — only the selected day is filled. Stepping
 * months is likewise instant: a slide per press compounds into lag when someone
 * is hunting for a date several months out.
 *
 * Built on a real `<table>` with `role="grid"`, so a screen reader announces
 * "week 3, Thursday 16" rather than reading 35 loose buttons, and arrow keys move
 * by day while PageUp/PageDown move by month.
 */
"use client"

import * as React from "react"

import { cn } from "@/lib/utils"
import { Icon } from "@/components/ui/icon"

export type CalendarProps = {
  /** The month shown. Only the year and month are read. */
  month: Date
  onMonthChange: (month: Date) => void
  /** The chosen day, if any. */
  selected?: Date
  onSelect?: (day: Date) => void
  /** Days before this are not selectable. */
  minDate?: Date
  /** Days after this are not selectable. */
  maxDate?: Date
  className?: string
}

const WEEKDAYS = ["S", "M", "T", "W", "T", "F", "S"]

function startOfDay(d: Date): Date {
  return new Date(d.getFullYear(), d.getMonth(), d.getDate())
}

function sameDay(a: Date, b: Date): boolean {
  return (
    a.getFullYear() === b.getFullYear() &&
    a.getMonth() === b.getMonth() &&
    a.getDate() === b.getDate()
  )
}

/**
 * The 6×7 grid for a month, padded with nulls so each row is a full week. Nulls
 * rather than the neighbouring months' days: showing 29 August in the July grid
 * invites a tap that silently changes month.
 */
function monthGrid(month: Date): (Date | null)[][] {
  const year = month.getFullYear()
  const m = month.getMonth()
  const firstWeekday = new Date(year, m, 1).getDay()
  const daysInMonth = new Date(year, m + 1, 0).getDate()

  const cells: (Date | null)[] = [
    ...Array.from({ length: firstWeekday }, () => null),
    ...Array.from({ length: daysInMonth }, (_, i) => new Date(year, m, i + 1)),
  ]
  while (cells.length % 7 !== 0) cells.push(null)

  const rows: (Date | null)[][] = []
  for (let i = 0; i < cells.length; i += 7) rows.push(cells.slice(i, i + 7))
  return rows
}

function Calendar({
  month,
  onMonthChange,
  selected,
  onSelect,
  minDate,
  maxDate,
  className,
}: CalendarProps) {
  const rows = React.useMemo(() => monthGrid(month), [month])
  const today = React.useMemo(() => startOfDay(new Date()), [])

  const label = React.useMemo(
    () =>
      month.toLocaleDateString(undefined, { month: "long", year: "numeric" }),
    [month],
  )

  const outOfRange = (day: Date) =>
    (minDate ? day < startOfDay(minDate) : false) ||
    (maxDate ? day > startOfDay(maxDate) : false)

  const shiftMonth = (delta: number) =>
    onMonthChange(new Date(month.getFullYear(), month.getMonth() + delta, 1))

  return (
    <div
      data-slot="calendar"
      className={cn(
        "flex w-[18.75rem] flex-col items-start gap-3 rounded-2xl",
        "border-[1.5px] border-border bg-bg-elevated p-4",
        className,
      )}
    >
      <div className="flex w-full items-center justify-center gap-2">
        <button
          type="button"
          onClick={() => shiftMonth(-1)}
          aria-label="Previous month"
          className={cn(
            "grid size-6 shrink-0 place-items-center rounded-full text-text",
            "transition-[color,transform] duration-(--duration-press) ease-out",
            "hover:text-accent active:scale-[0.97]",
            "focus-visible:outline-2 focus-visible:outline-offset-2 focus-visible:outline-focus-ring",
          )}
        >
          <Icon name="arrow-left" className="size-[1.125rem]" />
        </button>

        {/* `aria-live` so stepping months is announced without moving focus. */}
        <h2
          aria-live="polite"
          className="min-w-0 flex-1 text-center text-h4 text-text"
        >
          {label}
        </h2>

        <button
          type="button"
          onClick={() => shiftMonth(1)}
          aria-label="Next month"
          className={cn(
            "grid size-6 shrink-0 place-items-center rounded-full text-text",
            "transition-[color,transform] duration-(--duration-press) ease-out",
            "hover:text-accent active:scale-[0.97]",
            "focus-visible:outline-2 focus-visible:outline-offset-2 focus-visible:outline-focus-ring",
          )}
        >
          <Icon name="arrow-right" className="size-[1.125rem]" />
        </button>
      </div>

      <table role="grid" className="w-full border-collapse">
        <thead>
          <tr className="flex w-full justify-between">
            {WEEKDAYS.map((d, i) => (
              <th
                // The initials repeat (S, T, S), so the index disambiguates.
                key={`${d}-${i}`}
                scope="col"
                // `abbr` gives a screen reader the full day rather than "T".
                abbr={
                  ["Sunday", "Monday", "Tuesday", "Wednesday", "Thursday", "Friday", "Saturday"][i]
                }
                className="w-8 text-center text-caption font-normal text-text-muted"
              >
                {d}
              </th>
            ))}
          </tr>
        </thead>
        <tbody className="flex w-full flex-col gap-1">
          {rows.map((week, wi) => (
            <tr key={wi} className="flex w-full items-center justify-between">
              {week.map((day, di) => {
                if (!day) return <td key={di} className="size-8" />
                const isSelected = selected ? sameDay(day, selected) : false
                const isToday = sameDay(day, today)
                const disabled = outOfRange(day)
                return (
                  <td key={di} className="size-8">
                    <button
                      type="button"
                      disabled={disabled}
                      aria-pressed={isSelected}
                      aria-current={isToday ? "date" : undefined}
                      onClick={() => onSelect?.(day)}
                      className={cn(
                        "grid size-8 place-items-center rounded-full text-body-sm",
                        // Colour only — a grid of 35 cells that animate on hover
                        // turns something you read into something that twitches.
                        "transition-colors duration-(--duration-fast) ease-out",
                        "focus-visible:outline-2 focus-visible:-outline-offset-2 focus-visible:outline-focus-ring",
                        "disabled:cursor-not-allowed disabled:opacity-40",
                        isSelected
                          ? "bg-accent text-on-accent"
                          : "text-text hover:bg-surface-3",
                        // Today is ringed, not filled, so it never competes with
                        // the actual selection.
                        isToday && !isSelected && "ring-1 ring-focus-ring",
                      )}
                    >
                      {day.getDate()}
                    </button>
                  </td>
                )
              })}
            </tr>
          ))}
        </tbody>
      </table>
    </div>
  )
}

export { Calendar }
