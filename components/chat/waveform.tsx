/**
 * Waveform — the gradient bar meter shared by voice recording and playback.
 *
 * Figma draws the same object in two places: `Composer` State=Recording and
 * `AttachmentPreview` Type=Audio. Both are 6px-wide bars at radius 100 filled
 * with `linear-gradient(350deg, blue/500 35.74%, blue/300 64.26%)`, 2px apart.
 * One component, because they must not drift apart.
 *
 * ── MOTION ───────────────────────────────────────────────────────────────────
 * The two modes animate for DIFFERENT reasons, so they animate differently:
 *
 *   recording  Bars move continuously while the mic is hot. This is the one
 *              place a loop is right: it is a liveness indicator, and a static
 *              meter during recording reads as a frozen app. Each bar scales on
 *              its own offset so the row ripples rather than pulsing as a block.
 *
 *   playing    Bars do NOT dance. Playback progress is real information, so the
 *              meter FILLS left-to-right in step with the audio — bars ahead of
 *              the playhead are dimmed. A bouncing meter during playback would
 *              be decoration pretending to be data.
 *
 *   idle       Static. Nothing is happening, so nothing moves.
 *
 * ── NOT YET REACTIVE TO THE MIC ──────────────────────────────────────────────
 * The recording bars run a fixed decorative loop; they do NOT respond to how
 * loudly you are speaking. Making them do so needs the Web Audio API — an
 * AnalyserNode over the MediaStream, reading `getByteFrequencyData` on each
 * frame and mapping bins to bar heights. That is real work and it belongs with
 * the capture pipeline that actually owns the MediaStream, not here.
 *
 * The seam is ready for it: pass `levels` (a 0–1 array, one entry per bar) and
 * the component renders those instead of the loop. Until the recorder supplies
 * them, the loop is the honest placeholder — it says "we are listening" without
 * pretending to visualise sound it cannot hear.
 * ─────────────────────────────────────────────────────────────────────────────
 *
 * Only `transform` and `opacity` animate — never height, which would relayout
 * the row on every frame. Under `prefers-reduced-motion` the recording loop
 * stops and the bars hold their shape; the state is still carried by the
 * VoiceButton's colour and its live region.
 */
"use client"

import { cn } from "@/lib/utils"

/**
 * Bar heights in px, taken verbatim from the Figma CSS (Composer
 * State=Recording, 17 bars; AttachmentPreview Type=Audio, 9 bars). Not a random
 * pattern — it swells to a peak and tapers, which is what makes it read as a
 * voice clip rather than an equaliser.
 */
const RECORDING_BARS = [
  4, 8, 16, 12, 14, 20, 16, 18, 28, 20, 16, 18, 12, 24, 16, 8, 4,
]
const PLAYBACK_BARS = [4, 12, 18, 16, 24, 16, 12, 16, 4]

/** Figma sets bar 4 to 0.8 opacity; everything else is full strength. */
const RECORDING_DIMMED = new Set([3])

export type WaveformMode = "idle" | "recording" | "playing"

export type WaveformProps = {
  mode?: WaveformMode
  /** 0–1 playhead position. Only used when `mode === "playing"`. */
  progress?: number
  /** `recording` uses the 17-bar figure; `playback` the 9-bar one. */
  variant?: "recording" | "playback"
  /**
   * Live mic amplitudes, 0–1, one per bar. When supplied, these drive the bar
   * heights and the decorative loop is switched off — the meter is then showing
   * real sound rather than miming it. Feed from a Web Audio AnalyserNode.
   */
  levels?: readonly number[]
  className?: string
}

function Waveform({
  mode = "idle",
  progress = 0,
  variant = "playback",
  levels,
  className,
}: WaveformProps) {
  const shape = variant === "recording" ? RECORDING_BARS : PLAYBACK_BARS
  // Live levels win over the static shape, and switch the loop off.
  const bars = levels?.length
    ? levels.map((l) => 4 + Math.max(0, Math.min(1, l)) * 24)
    : shape
  const live = Boolean(levels?.length)
  const recording = mode === "recording" && !live
  const playing = mode === "playing"

  return (
    <div
      aria-hidden
      data-slot="waveform"
      data-mode={mode}
      className={cn(
        // Figma's Waves frame is 28px of BARS, but the row it sits in is as tall
        // as the 40px controls beside it. Sizing the container to 28px let the
        // Composer collapse around it on entering the recording state; the bars
        // stay 28px and the BOX matches its siblings, so the bar height is
        // constant across every state.
        "flex h-10 min-w-0 flex-1 items-center justify-center gap-0.5",
        className,
      )}
    >
      {bars.map((height, index) => {
        // Bars behind the playhead are full strength; ahead of it, dimmed.
        const played = playing && index / bars.length <= progress
        return (
          <span
            key={index}
            className={cn(
              "w-1.5 shrink-0 rounded-full",
              // Opacity is the only thing that transitions during playback, so
              // the fill tracks the audio without touching layout.
              "transition-opacity duration-(--duration-fast) ease-out",
              // The loop is liveness, and only while actually recording.
              recording && "motion-safe:animate-[waveform_1s_ease-in-out_infinite]",
              playing && !played && "opacity-30",
              recording && RECORDING_DIMMED.has(index) && "opacity-80",
            )}
            style={{
              // Live levels transition; the static shape does not need to.
              height: `${height}px`,
              transition: live ? "height 80ms linear" : undefined,
              backgroundImage:
                "linear-gradient(350.44deg, var(--blue-500) 35.74%, var(--blue-300) 64.26%)",
              // Stagger so the row ripples instead of pulsing as one block.
              animationDelay: recording ? `${index * 60}ms` : undefined,
            }}
          />
        )
      })}
    </div>
  )
}

export { Waveform }
