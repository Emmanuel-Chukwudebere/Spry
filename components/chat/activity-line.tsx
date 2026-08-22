/**
 * ActivityLine — the coach's live status, IN the thread.
 *
 * Replaces the status line that briefly lived in `ChatTopBar`. Three reasons the
 * thread is the right home, all of which the header got wrong:
 *
 *   1. The status is EPHEMERAL; the top bar is permanent chrome. A line that
 *      changes three or four times per exchange does not belong in a bar that
 *      never moves — and it forced four ChatTopBar variants for something that
 *      was never a property of the header.
 *   2. It becomes part of the TRANSCRIPT. With the coach able to write to the
 *      ledger, "Updated your japa fund" as a thread line IS the audit trail:
 *      scroll back and see what was done to your money. In the header it
 *      evaporates the moment the next status replaces it.
 *   3. It sits where the answer will appear, so the eye is already in the right
 *      place when the reply arrives.
 *
 * ── ONE SIGNAL: A TRAVELLING SHIMMER ─────────────────────────────────────────
 * The label and the icon both carry the same sweep (`.shimmer-sweep` /
 * `.shimmer-sweep-icon`), so the whole line pulses as one thing rather than two
 * elements animating independently.
 *
 * NOTHING ROTATES. An earlier version spun every glyph, which was wrong twice
 * over: a rotating receipt or magnifier means nothing (these are objects with a
 * fixed orientation, so rotation reads as a rendering bug), and a spinning brand
 * mark is just a spinner wearing a logo — it says "loading", not "your coach is
 * working". Only `thinking` animates its own artwork, via `SpryMark`, and it
 * breathes in place instead of turning.
 *
 * Deliberately NOT `animate-pulse` either: a whole-element fade reads as a broken
 * component, whereas a travelling highlight has DIRECTION — the same reasoning as
 * `TypingIndicator`'s staggered dots.
 *
 * A resolved line keeps its glyph but drops all motion and the accent, becoming a
 * quiet record. `done` uses `tick-circle`, never `tick-square` (house rule).
 */
"use client"

import * as React from "react"

import { cn } from "@/lib/utils"
import { Icon, type IconName } from "@/components/ui/icon"
import { SpryMark } from "@/components/ui/spry-mark"

/**
 * What the coach is doing. The split that matters is `acting` vs everything else:
 * only `acting` writes to the user's records, so it is the only one whose label
 * must name the thing being changed.
 */
export type ActivityKind =
  | "thinking"
  | "reading"
  | "acting"
  | "searching"
  | "done"
  | "failed"

/** Glyph per kind. `thinking` has none — the brand mark itself is the signal. */
const GLYPH: Partial<Record<ActivityKind, IconName>> = {
  reading: "receipt-item",
  acting: "magicpen",
  searching: "search-normal",
  done: "tick-circle",
  failed: "warning-2",
}

const LIVE: ActivityKind[] = ["thinking", "reading", "acting", "searching"]

export type ActivityLineProps = {
  kind: ActivityKind
  /**
   * The label. On `acting`, say WHAT changed — "Updating your japa fund" beats
   * "Working on it", because a user watching their money move deserves to know
   * which record is moving.
   */
  children: React.ReactNode
  className?: string
}

function ActivityLine({ kind, children, className }: ActivityLineProps) {
  const isLive = LIVE.includes(kind)
  const glyph = GLYPH[kind]

  return (
    <div
      data-slot="activity-line"
      data-kind={kind}
      // `polite`, not `assertive`: the coach changes state several times per
      // exchange and must not interrupt what the user is reading.
      aria-live={isLive ? "polite" : "off"}
      className={cn("flex items-center gap-2 py-1", className)}
    >
      {kind === "thinking" ? (
        // No glyph — the mark itself is the signal, and it is the ONLY thing that
        // animates its own artwork. Small: it sits beside caption-sized text, so a
        // 14px mark matches the line rather than looming over it.
        <SpryMark animate className="h-3.5 w-auto" />
      ) : (
        // The icon IDENTIFIES the work; the shimmer says it is in progress. Earlier
        // these rotated, which was wrong — a spinning receipt means nothing, and
        // rotation on a glyph with a fixed orientation reads as a bug.
        <Icon
          name={glyph ?? "magicpen"}
          className={cn(
            "size-4 shrink-0",
            kind === "failed" ? "text-warning" : isLive ? "text-accent" : "text-text-faint",
            isLive && "shimmer-sweep-icon",
          )}
        />
      )}

      <p
        className={cn(
          "min-w-0 truncate text-caption",
          // `shimmer-sweep`, not `text-shimmer`: tailwind-merge treats any `text-*`
          // class as a colour utility and would drop it against `text-text-muted`.
          isLive ? "shimmer-sweep text-text-muted" : "text-text-faint",
        )}
      >
        {children}
      </p>
    </div>
  )
}

export { ActivityLine }
