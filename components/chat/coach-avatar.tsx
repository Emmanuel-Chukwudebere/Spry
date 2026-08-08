/**
 * CoachAvatar — the coach's identity mark.
 *
 * A blue circle with the sparkle glyph. This is the one recurring signal that
 * says "a machine is speaking", so it appears wherever the coach does: chat
 * bubbles, insight cards, proposal cards. It carries a real accessible name
 * rather than being decorative — who is talking is information.
 */
import { cn } from "@/lib/utils"
import { Icon } from "@/components/ui/icon"

export type CoachAvatarProps = {
  size?: "sm" | "md" | "lg"
  /** Soft blue halo — used on the Chat screen's header. */
  glow?: boolean
  className?: string
}

const SIZE: Record<NonNullable<CoachAvatarProps["size"]>, string> = {
  sm: "size-8 [&_svg]:size-4",
  md: "size-10 [&_svg]:size-5",
  lg: "size-14 [&_svg]:size-7",
}

function CoachAvatar({ size = "md", glow = false, className }: CoachAvatarProps) {
  return (
    <span
      data-slot="coach-avatar"
      className={cn(
        "relative grid shrink-0 place-items-center rounded-full bg-accent text-on-accent",
        SIZE[size],
        glow && "ring-6 ring-info-surface",
        className,
      )}
    >
      {/* bulk: the coach mark is always "on", so it takes the active weight. */}
      <Icon name="magicpen" weight="bulk" />
      <span className="sr-only">Spry coach</span>
    </span>
  )
}

export { CoachAvatar }
