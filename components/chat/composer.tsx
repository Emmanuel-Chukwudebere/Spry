/**
 * Composer / ChatInput — Figma: `Composer` (COMPONENT_SET, 6 variants)
 *
 *   State = Idle | Focus | Typing | Recording | Sending | Disabled
 *
 * Per the Figma CSS: a liquid-glass pill — Figma's `GLASS` effect (radius 10)
 * over a 20% fill, 8px padding, 8px gap, radius 999 — the same material as
 * BottomNav, because the two ship as one floating unit. See `.glass` in
 * globals.css; a plain `backdrop-blur` is not the same thing.
 *
 *   Idle       ghost attach · placeholder in `text-faint` · VoiceButton
 *              (`bg-elevated` @40%) · send
 *   Focus      same, value in `text`
 *   Typing     radius 999 -> 16 and the bar grows to 94px as the textarea wraps.
 *              The pill only stops being a pill once there is real content.
 *   Recording  56px tall — the SAME height as Idle, never shorter.
 *              The attach control is NOT swapped for a different glyph: it is
 *              the same `twotone/add` ROTATED -45°, so the plus turns into an ×
 *              (`transform: rotate(-45deg)` in the Figma CSS). Rotating rather
 *              than swapping means the mark visibly pivots from "add" to
 *              "cancel", which reads as one control changing job rather than two
 *              controls trading places.
 *              The waveform replaces the text (`Value` goes `display: none`),
 *              the voice control becomes stop, and send stays.
 *   Sending    unchanged layout, send at opacity 0.6
 *   Disabled   unchanged layout at reduced opacity
 *
 * ── THE SEND BUTTON ──────────────────────────────────────────────────────────
 * Read straight off the variants: the fill is `accent` in ALL SIX states — what
 * changes is opacity and glyph weight.
 *
 *   nothing to send (Idle / Focus / Disabled)  opacity 0.4 · twotone/send-2
 *   ready to send   (Typing / Recording)       opacity 1   · BULK/send-2
 *   in flight       (Sending)                  opacity 0.6 · twotone/send-2
 *
 * So the button is always present and always blue; it reads as disabled by being
 * dimmed, and the twotone -> bulk swap is what marks it live. Never hide it: a
 * control that appears mid-typing shifts the others under the user's thumb.
 * Sending also doesn't disable the bar — the composer must not go dead while a
 * request is in flight.
 * ─────────────────────────────────────────────────────────────────────────────
 *
 * This is also the quick-capture surface — text, voice and photo all enter here
 * and pair with ProposalCard for review-before-save.
 */
"use client"

import * as React from "react"

import { cn } from "@/lib/utils"
import { Icon } from "@/components/ui/icon"
import { IconButton } from "@/components/ui/icon-button"
import { VoiceButton } from "@/components/chat/voice-button"
import { Waveform } from "@/components/chat/waveform"

export type ComposerState =
  | "idle"
  | "typing"
  | "recording"
  | "sending"
  | "disabled"

export type ComposerProps = {
  value: string
  onValueChange: (value: string) => void
  onSubmit: () => void
  state?: ComposerState
  placeholder?: string
  /** Show the attach control. */
  hasAttach?: boolean
  /** Show the voice control. */
  hasVoice?: boolean
  onAttach?: () => void
  onVoiceStart?: () => void
  onVoiceStop?: () => void
  /** Discards the in-progress recording. Distinct from stopping it. */
  onVoiceCancel?: () => void
  /** Max rows before the textarea scrolls instead of growing. */
  maxRows?: number
  className?: string
}

function Composer({
  value,
  onValueChange,
  onSubmit,
  state = "idle",
  placeholder = "Ask your coach or log an expense to see the magic of Spry",
  hasAttach = true,
  hasVoice = true,
  onAttach,
  onVoiceStart,
  onVoiceStop,
  onVoiceCancel,
  maxRows = 6,
  className,
}: ComposerProps) {
  const textareaRef = React.useRef<HTMLTextAreaElement>(null)

  const sending = state === "sending"
  const recording = state === "recording"
  const disabled = state === "disabled"
  const hasDraft = value.trim().length > 0
  const canSend = hasDraft && !sending && !disabled

  // Auto-grow to `maxRows`, then scroll. Recomputed on every value change so
  // deleting lines shrinks the bar back down.
  React.useEffect(() => {
    const node = textareaRef.current
    if (!node) return
    node.style.height = "auto"
    const lineHeight = Number.parseFloat(getComputedStyle(node).lineHeight) || 26
    node.style.height = `${Math.min(node.scrollHeight, lineHeight * maxRows)}px`
  }, [value, maxRows])

  const handleKeyDown = (event: React.KeyboardEvent<HTMLTextAreaElement>) => {
    // Enter sends; Shift+Enter is a newline.
    if (event.key === "Enter" && !event.shiftKey) {
      event.preventDefault()
      if (canSend) onSubmit()
    }
  }

  return (
    <form
      data-slot="composer"
      data-state={state}
      onSubmit={(event) => {
        event.preventDefault()
        if (canSend) onSubmit()
      }}
      className={cn(
        "glass flex items-center gap-2 p-2",
        // Radius relaxes from a pill to a rounded box once the draft wraps.
        "transition-[border-radius,opacity] duration-(--duration-base) ease-out",
        hasDraft ? "items-end rounded-2xl" : "rounded-full",
        disabled && "opacity-50",
        className,
      )}
    >
      {hasAttach && (
        <IconButton
          type="button"
          variant="ghost"
          size="md"
          label={recording ? "Cancel recording" : "Attach a photo or receipt"}
          onClick={recording ? onVoiceCancel : onAttach}
          disabled={disabled || sending}
        >
          {/* One glyph, two jobs: the plus PIVOTS -45° into an ×, per Figma. */}
          <Icon
            name="add"
            className={cn(
              "size-5 transition-transform duration-(--duration-base) ease-out",
              recording && "-rotate-45",
            )}
          />
        </IconButton>
      )}

      {recording ? (
        // The waveform takes the text's place while the mic is hot — there is
        // nothing to read, and a moving meter is what says "we are listening".
        <Waveform mode="recording" variant="recording" />
      ) : (
        <textarea
          ref={textareaRef}
          data-slot="composer-input"
          rows={1}
          value={value}
          onChange={(event) => onValueChange(event.target.value)}
          onKeyDown={handleKeyDown}
          placeholder={placeholder}
          disabled={disabled}
          aria-label="Message"
          className={cn(
            "min-w-0 flex-1 resize-none self-center border-0 bg-transparent px-1 py-2",
            "text-body-lg outline-none placeholder:text-text-faint",
            "disabled:cursor-not-allowed",
            // A long placeholder wraps a rows=1 textarea, making the bar three
            // lines tall before the user has typed anything. Keep it on one line
            // until there IS a draft, then allow the auto-grow to take over.
            hasDraft
              ? "text-text whitespace-pre-wrap"
              : "overflow-hidden text-nowrap text-text-faint",
          )}
        />
      )}

      {/* Recording swaps the voice control for the waveform above. */}
      {hasVoice && !recording && (
        <VoiceButton
          state={sending ? "processing" : "idle"}
          onStart={onVoiceStart}
          onStop={onVoiceStop}
          disabled={disabled || sending}
        />
      )}

      {recording && (
        <VoiceButton state="recording" onStop={onVoiceStop} />
      )}

      <IconButton
        type="submit"
        variant="filled"
        tone="accent"
        size="md"
        label={sending ? "Sending" : "Send"}
        disabled={!canSend}
        className={cn(
          // Fill stays `accent` throughout; opacity carries the state.
          "transition-opacity duration-(--duration-base) ease-out",
          sending
            ? "opacity-60"
            : canSend
              ? "opacity-100"
              : "opacity-40",
          // The IconButton's own disabled:opacity-50 would fight the 0.4 above.
          "disabled:opacity-40",
        )}
      >
        {/* In flight, the glyph becomes a real spinner — a pulsing send arrow
            reads as a rendering glitch, not as progress. */}
        {sending ? (
          <Icon name="refresh" className="size-5 motion-safe:animate-spin" />
        ) : (
          // twotone at rest, BULK once there's something to send.
          <Icon
            name="send-2"
            weight={canSend ? "bulk" : "twotone"}
            className="size-5"
          />
        )}
      </IconButton>
    </form>
  )
}

export { Composer }
