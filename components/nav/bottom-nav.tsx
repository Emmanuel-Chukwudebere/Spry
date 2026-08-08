/**
 * BottomNav — Figma: `BottomNav` (COMPONENT_SET, 4 variants)
 *
 *   ActiveTab = Home | Goals | Insights | Back
 *
 * Per the Figma CSS this is NOT an opaque chrome bar. Both the bar and its
 * active tab carry Figma's `GLASS` effect (radius 10) over a 20% fill — Apple's
 * liquid-glass material, implemented as `.glass` in globals.css. Content scrolls
 * UNDER it rather than stopping at it, which is the whole point of the treatment.
 *
 *   Root        360×120, transparent, radius 400 — holds two stacked rows
 *   Main        56px tall, `.glass`, radius 400, 4px padding/gap
 *   Tab         48px, flex-1, radius 400, 4px gap, 20px icon + Mobile/Caption
 *               label. The ACTIVE tab is a `.glass-raised` pill with an `accent`
 *               label; INACTIVE labels are `text` (see below).
 *
 * A note on the inactive label, because the file is misleading here: Figma binds
 * it to `on-primary` but renders it #0A0A0B. `on-primary` means "ink ON the
 * near-black primary fill", i.e. white — correct for an opaque Ink bar, wrong
 * here, because this bar is GLASS over a light page. Binding literally to
 * `on-primary` made every inactive tab invisible. The token that matches what
 * Figma actually draws is `text`, and it is also the one that stays legible when
 * the page behind the glass is light or dark.
 *   Composer    a real Composer instance stacked under Main (Home/Goals/Insights)
 *   Back        the `Back` variant swaps the Composer row for a 56×56 back
 *               button beside a narrowed 296px Main
 *
 * Three tabs, not four — Coach lives in the Composer row beneath, which is why
 * the nav and the composer ship as one component.
 *
 * MOTION (Apple §1, §7 + Emil):
 *   • The active pill is a single element that slides between tabs, so the
 *     highlight travels rather than cross-fading — spatial consistency. It uses
 *     a critically-damped spring feel (no overshoot) because tapping a tab is
 *     not a momentum gesture.
 *   • Feedback is on pointer-DOWN (`:active`), not on release.
 *   • Tab switching happens tens of times a day, so the motion is deliberately
 *     fast (200ms) and subtle — anything showier would wear out immediately.
 */
"use client"

import * as React from "react"
import { cn } from "@/lib/utils"
import { Icon, type IconName } from "@/components/ui/icon"

export type NavTab = "home" | "goals" | "insights"

export type BottomNavProps = {
  active: NavTab
  onNavigate: (tab: NavTab) => void
  /** Renders the `Back` variant: a back button beside a narrowed tab row. */
  onBack?: () => void
  /** The Composer row. Omitted in the `Back` variant. */
  composer?: React.ReactNode
  className?: string
}

/**
 * Glyphs per Figma. The ACTIVE tab renders at the `bulk` weight and inactive
 * ones at `twotone` — the file's convention for a live control, and a second
 * cue beyond colour for which tab you are on.
 */
const TABS: { id: NavTab; label: string; icon: IconName }[] = [
  { id: "home", label: "Home", icon: "home-2" },
  { id: "goals", label: "Goals", icon: "gps" },
  { id: "insights", label: "Insights", icon: "chart" },
]

function BottomNav({
  active,
  onNavigate,
  onBack,
  composer,
  className,
}: BottomNavProps) {
  const activeIndex = TABS.findIndex((tab) => tab.id === active)

  return (
    <div
      data-slot="bottom-nav"
      className={cn(
        "flex w-full flex-col items-stretch gap-2",
        // Clear the iOS home indicator on a PWA.
        "pb-[max(0.5rem,env(safe-area-inset-bottom))]",
        className,
      )}
    >
      <div className="flex items-stretch gap-2">
        <nav
          aria-label="Main"
          // Grid, not flex: equal columns mean the travelling pill can be one
          // grid cell wide and simply move between columns. Sizing it as a
          // percentage of a padded flex row made its width, `left` and transform
          // resolve against different boxes, which collapsed the whole bar.
          className="glass relative grid min-w-0 flex-1 grid-cols-3 gap-1 rounded-full p-1"
          style={{
            gridTemplateColumns: `repeat(${TABS.length}, minmax(0, 1fr))`,
          }}
        >
          {/* One travelling pill rather than a fill per tab: the highlight moves
              between tabs, which reads as the same object relocating. */}
          <span
            aria-hidden
            className={cn(
              // A denser pane than the bar beneath it: stacking two 20% panes
              // would collapse legibility, so the active pill goes glass-raised.
              "glass-raised pointer-events-none rounded-full",
              // Occupies the active column exactly — no negative margin. `-m-px`
              // grew it 1px past its cell, which on the LAST tab pushed it
              // outside the bar's rounded edge and read as the highlight
              // bleeding out of the pill.
              "col-start-1 row-start-1",
              "transition-transform duration-(--duration-base) ease-out",
              "motion-reduce:transition-none",
            )}
            style={{
              // One full column plus the 4px gap, per index.
              transform: `translateX(calc(${activeIndex} * (100% + 0.25rem)))`,
            }}
          />

          {TABS.map((tab, index) => {
            const isActive = tab.id === active
            return (
              <button
                key={tab.id}
                type="button"
                onClick={() => onNavigate(tab.id)}
                aria-current={isActive ? "page" : undefined}
                // Every tab shares row 1 with the pill, so the pill sits behind
                // them rather than needing a z-index war.
                style={{ gridColumnStart: index + 1, gridRowStart: 1 }}
                className={cn(
                  "relative z-10 flex min-w-0 flex-col items-center justify-center gap-1",
                  "rounded-full py-1",
                  // Press feedback is instant and on pointer-down.
                  "transition-[color,transform] duration-(--duration-press) ease-out",
                  "active:scale-[0.97]",
                  "focus-visible:outline-2 focus-visible:outline-offset-2 focus-visible:outline-accent",
                  isActive ? "text-accent" : "text-text",
                )}
              >
                {/* bulk marks the live tab — a cue that survives greyscale. */}
                <Icon
                  name={tab.icon}
                  weight={isActive ? "bulk" : "twotone"}
                  className="size-5"
                />
                <span className="text-caption">{tab.label}</span>
              </button>
            )
          })}
        </nav>

        {/* AFTER the tab bar, per the Figma Back variant — a separate pill to the
            right of a narrowed Main, not a control inside the bar and not in the
            TopBar. Back belongs at thumb height with the rest of the nav. */}
        {onBack && (
          <button
            type="button"
            onClick={onBack}
            aria-label="Go back"
            className={cn(
              "glass grid size-14 shrink-0 place-items-center rounded-full",
              "text-text transition-transform duration-(--duration-press) ease-out",
              "active:scale-[0.97]",
              "focus-visible:outline-2 focus-visible:outline-offset-2 focus-visible:outline-accent",
            )}
          >
            <Icon name="arrow-left" className="size-5" />
          </button>
        )}
      </div>

      {/* The Composer row is part of this component in Figma — the coach input
          and the nav are one floating unit. */}
      {!onBack && composer}
    </div>
  )
}

export { BottomNav }
