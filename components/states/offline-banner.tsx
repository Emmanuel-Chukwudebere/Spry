/**
 * OfflineBanner — Figma: `OfflineBanner` (COMPONENT)
 *
 * Per the Figma CSS: 320×48, radius 12, 12px/16px padding, 10px gap,
 * `warning-surface` fill with a 1px `warning-border` — a rounded CARD, not a
 * full-width edge-to-edge strip.
 *
 * Reassures rather than warns: on a PWA that captures expenses, "we'll sync when
 * you're back" is the only message that matters, and it's true — captures queue
 * locally.
 *
 * MOTION: enters and exits along the same path (down from the top), so
 * reconnecting reads as the banner retreating the way it arrived. Under
 * reduced-motion it cross-fades instead of sliding.
 */
import { WifiOff } from "lucide-react"

import { cn } from "@/lib/utils"

export type OfflineBannerProps = {
  message?: string
  className?: string
}

function OfflineBanner({
  message = "You're offline — new entries will sync when you reconnect.",
  className,
}: OfflineBannerProps) {
  return (
    <div
      data-slot="offline-banner"
      role="status"
      aria-live="polite"
      className={cn(
        "flex items-center gap-2.5 rounded-xl border border-warning-border",
        "bg-warning-surface px-4 py-3",
        // Enter from above, the direction it will leave in.
        "motion-safe:animate-in motion-safe:slide-in-from-top-2 motion-safe:fade-in",
        "motion-safe:duration-200 motion-safe:ease-out",
        className,
      )}
    >
      <WifiOff
        className="size-[1.125rem] shrink-0 text-warning-text"
        aria-hidden
      />
      <p className="min-w-0 flex-1 text-body-sm text-warning-text">{message}</p>
    </div>
  )
}

export { OfflineBanner }
