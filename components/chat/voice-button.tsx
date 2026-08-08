/**
 * VoiceButton — Figma: `VoiceButton` (COMPONENT_SET, 3 variants)
 *
 *   State = Idle | Recording | Processing
 *
 * Per the Figma CSS: 40×40, radius 999.
 *   Idle        Figma's `GLASS` effect over a 40% fill — it sits ON the
 *               Composer's glass bar, so it needs the DENSER pane
 *               (`.glass-raised`); two 20% panes stacked would collapse
 *               legibility · twotone/microphone
 *   Recording   solid `danger-fill` — the material gives way to an opaque alarm
 *               colour, because "we are listening" must not be see-through ·
 *               BULK/stop-circle, so the glyph becomes a STOP control rather
 *               than a lit-up mic and the way out is obvious
 *   Processing  the idle pane at opacity 0.6 · twotone/microphone
 *
 * Recording is the one legitimate use of red as an ambient state: "we are
 * listening to you" warrants alarm-grade visibility. It is also announced via a
 * live region, because a user who can't see the pulse still needs to know the
 * mic is hot.
 */
"use client"

import { cn } from "@/lib/utils"
import { Icon } from "@/components/ui/icon"

export type VoiceState = "idle" | "recording" | "processing"

export type VoiceButtonProps = {
  state?: VoiceState
  onStart?: () => void
  onStop?: () => void
  disabled?: boolean
  className?: string
}

function VoiceButton({
  state = "idle",
  onStart,
  onStop,
  disabled,
  className,
}: VoiceButtonProps) {
  const recording = state === "recording"
  const processing = state === "processing"

  const label = recording
    ? "Stop recording"
    : processing
      ? "Processing recording"
      : "Record a voice note"

  return (
    <button
      type="button"
      data-slot="voice-button"
      data-state={state}
      aria-pressed={recording}
      aria-label={label}
      disabled={disabled || processing}
      onClick={recording ? onStop : onStart}
      className={cn(
        "grid size-10 shrink-0 place-items-center rounded-full",
        "transition-[background-color,opacity,transform] duration-(--duration-fast) ease-out",
        "active:scale-[0.97] active:duration-(--duration-press)",
        "focus-visible:outline-2 focus-visible:outline-offset-2 focus-visible:outline-focus-ring",
        "disabled:cursor-not-allowed",
        recording
          ? "bg-danger-fill text-danger-on-fill motion-safe:animate-pulse"
          : "glass-raised text-text",
        processing && "opacity-60",
        className,
      )}
    >
      {/* Recording shows a STOP glyph at the bulk weight — the active state. */}
      {recording ? (
        <Icon name="stop-circle" weight="bulk" className="size-5" />
      ) : (
        <Icon name="microphone" className="size-5" />
      )}

      {/* Announce the transition, not just the control's name. */}
      <span aria-live="polite" className="sr-only">
        {recording ? "Recording" : processing ? "Processing" : ""}
      </span>
    </button>
  )
}

export { VoiceButton }
