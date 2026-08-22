/**
 * TypingIndicator — Figma: `TypingIndicator` (COMPONENT)
 *
 * Three accent dots, unboxed, shown while the coach composes.
 *
 * NO PILL (2026-08-12). It was `bg-elevated`, matching the coach bubble at the
 * time. The coach bubble lost its fill, and this had to follow: the dots are the
 * coach mid-sentence, so a pill here that the finished sentence does not have would
 * make the reply appear to shed a container as it arrives. Horizontal padding goes
 * with the fill for the same reason as the bubble — unboxed content aligns to the
 * thread margin.
 *
 * MOTION: each dot lifts and brightens in turn on a 160ms offset, so the row
 * reads as a RHYTHM. That rhythm is the whole message — it says a reply is on
 * its way, which is the one thing a user waiting on an AI response wants to
 * know. A plain opacity pulse (`animate-pulse`) reads as a flicker instead,
 * because three staggered fades have no direction.
 *
 * This is a legitimate loop: it has no start or end state to transition between,
 * and it is only on screen while a request is genuinely in flight.
 *
 * The status is carried by a live region as well as the motion, so a
 * screen-reader user hears "Coach is typing" rather than nothing, and under
 * reduced motion the dots hold still while the announcement still fires.
 */
import { cn } from "@/lib/utils"

export type TypingIndicatorProps = {
  className?: string
}

function TypingIndicator({ className }: TypingIndicatorProps) {
  return (
    <div
      data-slot="typing-indicator"
      role="status"
      aria-live="polite"
      className={cn(
        "inline-flex w-fit items-center gap-1 py-2.5",
        className,
      )}
    >
      {[0, 160, 320].map((delay) => (
        <span
          key={delay}
          aria-hidden
          className={cn(
            "size-1.5 rounded-full bg-accent opacity-40",
            "motion-safe:animate-[typing-dot_1.2s_ease-in-out_infinite]",
          )}
          style={{ animationDelay: `${delay}ms` }}
        />
      ))}
      <span className="sr-only">Coach is typing</span>
    </div>
  )
}

export { TypingIndicator }
