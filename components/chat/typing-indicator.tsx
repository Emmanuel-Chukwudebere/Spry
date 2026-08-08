/**
 * TypingIndicator — Figma: `TypingIndicator` (COMPONENT)
 *
 * Three shimmering accent dots while the coach composes a reply. The animation
 * is decorative; the status is carried by a live region, so a screen-reader user
 * hears "Coach is typing" instead of nothing.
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
        "inline-flex items-center gap-1 rounded-full bg-bg-elevated px-3 py-2",
        className,
      )}
    >
      {[0, 150, 300].map((delay) => (
        <span
          key={delay}
          aria-hidden
          className="size-1.5 animate-pulse rounded-full bg-accent"
          style={{ animationDelay: `${delay}ms` }}
        />
      ))}
      <span className="sr-only">Coach is typing</span>
    </div>
  )
}

export { TypingIndicator }
