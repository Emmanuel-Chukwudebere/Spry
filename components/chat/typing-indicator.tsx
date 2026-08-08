/**
 * TypingIndicator — Figma: `TypingIndicator` (COMPONENT)
 *
 * Three accent dots on a `bg-elevated` pill, shown while the coach composes.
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
        "inline-flex w-fit items-center gap-1 rounded-full bg-bg-elevated px-3 py-2.5",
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
