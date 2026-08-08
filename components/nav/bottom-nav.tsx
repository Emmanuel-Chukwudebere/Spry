/**
 * BottomNav — Figma: `BottomNav` (COMPONENT_SET, 4 variants)
 *
 *   ActiveTab = Home | Goals | Insights | Back
 *
 * Per the Figma CSS this is NOT an opaque chrome bar — it is a floating
 * translucent pill (radius 400px) that content scrolls beneath:
 *
 *   Root        360×120, transparent, radius 400 — holds two stacked rows
 *   Main        56px tall, `bg-elevated` @ 20%, radius 400, 4px padding/gap
 *   Tab         48px, flex-1, radius 400, 4px gap, 20px icon + Mobile/Caption
 *               label. ACTIVE tab gets the `bg-elevated` @ 20% pill and an
 *               `accent` label; inactive labels are `on-primary`.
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
        {onBack && (
          <button
            type="button"
            onClick={onBack}
            aria-label="Go back"
            className={cn(
              "grid size-14 shrink-0 place-items-center rounded-full",
              "bg-bg-elevated/20 supports-backdrop-filter:backdrop-blur-xl",
              "text-on-ink transition-transform duration-(--duration-press) ease-out",
              "active:scale-[0.97]",
              "focus-visible:outline-2 focus-visible:outline-offset-2 focus-visible:outline-accent",
            )}
          >
            <Icon name="arrow-left" className="size-5" />
          </button>
        )}

        <nav
          aria-label="Main"
          className={cn(
            "relative flex min-w-0 flex-1 items-stretch gap-1 rounded-full p-1",
            "bg-bg-elevated/20 supports-backdrop-filter:backdrop-blur-xl",
          )}
        >
          {/* One travelling pill rather than a fill per tab: the highlight moves
              between tabs, which reads as the same object relocating. */}
          <span
            aria-hidden
            className={cn(
              "pointer-events-none absolute inset-y-1 rounded-full bg-bg-elevated/20",
              "transition-transform duration-200 ease-out motion-reduce:transition-none",
            )}
            style={{
              width: `calc((100% - 0.5rem - ${(TABS.length - 1) * 0.25}rem) / ${TABS.length})`,
              left: "0.25rem",
              transform: `translateX(calc(${activeIndex} * (100% + 0.25rem)))`,
            }}
          />

          {TABS.map((tab) => {
            const isActive = tab.id === active
            return (
              <button
                key={tab.id}
                type="button"
                onClick={() => onNavigate(tab.id)}
                aria-current={isActive ? "page" : undefined}
                className={cn(
                  "relative z-10 flex min-w-0 flex-1 flex-col items-center justify-center gap-1",
                  "rounded-full py-1",
                  // Press feedback is instant and on pointer-down.
                  "transition-[color,transform] duration-(--duration-press) ease-out",
                  "active:scale-[0.97]",
                  "focus-visible:outline-2 focus-visible:outline-offset-2 focus-visible:outline-accent",
                  isActive ? "text-accent" : "text-on-ink",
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
      </div>

      {/* The Composer row is part of this component in Figma — the coach input
          and the nav are one floating unit. */}
      {!onBack && composer}
    </div>
  )
}

export { BottomNav }
