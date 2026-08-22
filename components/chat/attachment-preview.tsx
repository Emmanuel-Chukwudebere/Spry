/**
 * AttachmentPreview — Figma: `AttachmentPreview` (COMPONENT_SET, 3 variants)
 *
 *   Type = Image | Document | Audio
 *
 * Per the Figma CSS:
 *   Image     72×72, radius 12, the photo as a cover background
 *   Document  72×72, radius 12, `bg-elevated`, a centred 20px document-text
 *             glyph over a `Mobile/Label/Small` filename
 *   Audio     194×44 pill, radius 24, `bg-elevated` — a 20px play/pause glyph,
 *             the gradient Waveform, and a `Mobile/Body/Small` duration
 *
 * All three carry a 20px remove button filled `rgba(10,10,11,0.20)` with a 14px
 * close-circle. That translucent black works on a photo of any brightness, which
 * is why it is not a token — it is a scrim, not a surface.
 *
 * ── AUDIO PLAYBACK ───────────────────────────────────────────────────────────
 * Driven by a real <audio> element rather than a fake progress animation, so the
 * meter cannot drift out of sync with what the user is hearing. The waveform
 * fills in step with `timeupdate`; the label counts elapsed while playing and
 * shows total duration when paused, because "how far in am I" is the useful
 * number mid-playback and "how long is this" is the useful one before it.
 *
 * The toggle is play/PAUSE. Stop would imply discarding the recording, and that is
 * what the trailing ✕ is for — two controls must not mean the same thing.
 * ─────────────────────────────────────────────────────────────────────────────
 *
 * MOTION: enters with a 200ms fade + scale-from-0.95 (attachments appear as the
 * user picks them, and popping in unannounced is jarring). CSS transition, not a
 * keyframe, so adding several in quick succession retargets smoothly.
 */
"use client"

import * as React from "react"

import { cn } from "@/lib/utils"
import { Icon } from "@/components/ui/icon"
import { Waveform } from "@/components/chat/waveform"

export type AttachmentType = "image" | "document" | "audio"

export type AttachmentPreviewProps = {
  type: AttachmentType
  /** Image `src`, or the audio source URL. */
  src?: string
  /** Filename for `document`, alt text for `image`. */
  name?: string
  /** Pre-formatted fallback duration, e.g. "0:12", shown before metadata loads. */
  duration?: string
  onRemove?: () => void
  className?: string
}

/** Seconds → m:ss. */
function formatTime(seconds: number): string {
  if (!Number.isFinite(seconds)) return "0:00"
  const m = Math.floor(seconds / 60)
  const s = Math.floor(seconds % 60)
  return `${m}:${String(s).padStart(2, "0")}`
}

/**
 * The remove affordance, absolutely positioned so it never takes part in the
 * tile's layout.
 *
 * Figma's Document/Image tiles put it at `left: 62px; top: -10px` on a 72×72
 * tile — it deliberately OVERHANGS the top-right corner rather than sitting
 * inside it. That is the right call: inside, a 20px control eats the corner of a
 * 72px thumbnail; outside, it stays clear of the content and still reads as
 * belonging to the tile. The parent must therefore NOT clip overflow.
 *
 * The pill is different, because a pill has no corner to hang off — the control
 * goes on the right edge, vertically centred, where the eye already ends up
 * after the duration.
 *
 * Fill is Figma's `rgba(10,10,11,0.20)` on a tile, where it sits over a photo
 * and needs its own backing. On the pill it sits on a known light surface, so
 * the glyph's own ring is enough and a scrim would just be a grey blob.
 */
function RemoveButton({
  onRemove,
  label,
  placement,
}: {
  onRemove: () => void
  label: string
  placement: "tile" | "pill"
}) {
  return (
    <button
      type="button"
      onClick={onRemove}
      className={cn(
        "absolute z-10 grid place-items-center rounded-full",
        "transition-[transform,color,background-color] duration-(--duration-press) ease-out",
        "active:scale-[0.97]",
        "focus-visible:outline-2 focus-visible:outline-offset-2 focus-visible:outline-focus-ring",
        placement === "tile"
          ? [
              // Overhangs the corner, per Figma's left:62 / top:-10 on 72×72.
              "-top-2.5 -right-2.5 size-5",
              "bg-[color-mix(in_srgb,var(--neutral-950)_20%,transparent)]",
              "text-text backdrop-blur-sm",
              "hover:bg-[color-mix(in_srgb,var(--neutral-950)_35%,transparent)]",
            ]
          : [
              // On the pill's own surface: the glyph's ring is the affordance.
              "right-2.5 top-1/2 size-5 -translate-y-1/2",
              "text-text-faint hover:text-text",
            ],
      )}
    >
      <Icon name="close-circle" className="size-3.5" />
      <span className="sr-only">{label}</span>
    </button>
  )
}

const ENTER = [
  "motion-safe:animate-in motion-safe:fade-in motion-safe:zoom-in-95",
  "motion-safe:duration-200 motion-safe:ease-out",
]

function AttachmentPreview({
  type,
  src,
  name,
  duration,
  onRemove,
  className,
}: AttachmentPreviewProps) {
  const audioRef = React.useRef<HTMLAudioElement>(null)
  const [playing, setPlaying] = React.useState(false)
  const [elapsed, setElapsed] = React.useState(0)
  const [total, setTotal] = React.useState(0)

  const progress = total > 0 ? elapsed / total : 0

  const toggle = () => {
    const node = audioRef.current
    // No source yet (a note still uploading, or a placeholder) — the control
    // must not silently do nothing, so it is disabled rather than dead.
    if (!node) return
    if (node.paused) void node.play()
    else node.pause()
  }

  if (type === "audio") {
    return (
      <div
        data-slot="attachment-preview"
        data-type="audio"
        className={cn(
          "relative flex w-fit items-center gap-2 rounded-3xl bg-bg-elevated px-3 py-2.5",
          // Extra right padding only when removable, so the control has room
          // instead of sitting on top of the duration.
          onRemove && "pr-8",
          ENTER,
          className,
        )}
      >
        <button
          type="button"
          onClick={toggle}
          disabled={!src}
          aria-label={playing ? "Pause voice note" : "Play voice note"}
          className={cn(
            "grid size-5 shrink-0 place-items-center text-text",
            "transition-transform duration-(--duration-press) ease-out active:scale-[0.97]",
            "focus-visible:outline-2 focus-visible:outline-offset-2 focus-visible:outline-focus-ring",
            "disabled:cursor-not-allowed disabled:opacity-40",
          )}
        >
          {/*
            PAUSE, not stop. `stop-circle` shipped here and contradicted both the
            handler (`toggle` calls `audio.pause()`) and the aria-label — and stop
            implies discarding the recording, which is what the trailing ✕ does.
            bulk marks the live state, matching the file's twotone→bulk rule.
          */}
          <Icon
            name={playing ? "pause" : "play"}
            weight={playing ? "bulk" : "twotone"}
            className="size-5"
          />
        </button>

        <Waveform
          mode={playing ? "playing" : "idle"}
          progress={progress}
          variant="playback"
          className="w-27"
        />

        <span className="shrink-0 text-right text-body-sm text-text tabular-nums">
          {playing || elapsed > 0
            ? formatTime(elapsed)
            : total > 0
              ? formatTime(total)
              : (duration ?? "0:00")}
        </span>

        {src && (
          <audio
            ref={audioRef}
            src={src}
            preload="metadata"
            onPlay={() => setPlaying(true)}
            onPause={() => setPlaying(false)}
            onEnded={() => {
              setPlaying(false)
              setElapsed(0)
            }}
            onTimeUpdate={(e) => setElapsed(e.currentTarget.currentTime)}
            onLoadedMetadata={(e) => setTotal(e.currentTarget.duration)}
            className="hidden"
          />
        )}

        {onRemove && (
          <RemoveButton
            onRemove={onRemove}
            label="Remove voice note"
            placement="pill"
          />
        )}
      </div>
    )
  }

  if (type === "document") {
    return (
      <div
        data-slot="attachment-preview"
        data-type="document"
        className={cn(
          "relative flex size-18 flex-col items-center justify-center gap-2",
          "rounded-xl bg-bg-elevated p-1",
          ENTER,
          className,
        )}
      >
        <Icon name="document-text" className="size-5 text-text" />
        <span className="w-full truncate text-center text-label-sm text-text-muted">
          {name ?? "Document"}
        </span>
        {onRemove && (
          <RemoveButton
            onRemove={onRemove}
            label={`Remove ${name ?? "document"}`}
            placement="tile"
          />
        )}
      </div>
    )
  }

  return (
    // NOT `overflow-hidden` on the outer box: the remove control overhangs the
    // corner and would be clipped. The IMAGE gets its own clipping wrapper so
    // the photo still respects the radius.
    <div
      data-slot="attachment-preview"
      data-type="image"
      className={cn("relative size-18", ENTER, className)}
    >
      <div className="size-full overflow-hidden rounded-xl bg-bg-elevated">
        {src && (
          // eslint-disable-next-line @next/next/no-img-element -- a local object
          // URL from the file picker; next/image cannot optimise a blob.
          <img
            src={src}
            alt={name ?? "Attachment"}
            className="size-full object-cover"
          />
        )}
      </div>
      {onRemove && (
        <RemoveButton
          onRemove={onRemove}
          label={`Remove ${name ?? "image"}`}
          placement="tile"
        />
      )}
    </div>
  )
}

export { AttachmentPreview }
