/**
 * VoiceButton — Figma: `VoiceButton` (COMPONENT_SET, 3 variants)
 *
 *   State = Idle | Recording | Processing
 *
 * Recording pulses the danger fill — the one legitimate use of red as an
 * ambient state, since "we are listening to you" warrants alarm-grade
 * visibility. It is also announced (`aria-pressed` + a live label), because a
 * user who can't see the pulse still needs to know the mic is hot.
 */
"use client"

import { Loader2, Mic, Square } from "lucide-react"

import { cn } from "@/lib/utils"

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
        "grid size-8 shrink-0 place-items-center rounded-full transition-colors duration-150",
        "focus-visible:outline-2 focus-visible:outline-offset-2 focus-visible:outline-focus-ring",
        "disabled:cursor-not-allowed disabled:opacity-50",
        "[&_svg]:size-4",
        recording
          ? "animate-pulse bg-danger-fill text-danger-on-fill"
          : "text-text hover:bg-surface-3",
        className,
      )}
    >
      {processing ? (
        <Loader2 className="animate-spin" aria-hidden />
      ) : recording ? (
        <Square aria-hidden />
      ) : (
        <Mic aria-hidden />
      )}
      {/* Announce the transition, not just the control's name. */}
      <span aria-live="polite" className="sr-only">
        {recording ? "Recording" : processing ? "Processing" : ""}
      </span>
    </button>
  )
}

export { VoiceButton }
