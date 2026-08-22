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
  // Short enough to FIT the bar at a phone width. `text-overflow: ellipsis` does
  // not work on a <textarea> — it only applies to a single-line block container —
  // so an over-long placeholder clips mid-word with no "…" and there is no CSS
  // fix. Figma's longer string is a desktop-frame artefact; the honest fix is
  // copy that fits. The full invitation belongs in the thread's empty state,
  // where there is room for it.
  placeholder = "Ask or log an expense",
  hasAttach = true,
  hasVoice = true,
  onAttach,
  onVoiceStart,
  onVoiceStop,
  onVoiceCancel,
  maxRows = 5,
  className,
}: ComposerProps) {
  const textareaRef = React.useRef<HTMLTextAreaElement>(null)

  const sending = state === "sending"
  const recording = state === "recording"
  const disabled = state === "disabled"
  const hasDraft = value.trim().length > 0
  const canSend = hasDraft && !sending && !disabled

  /**
   * Has the draft actually WRAPPED onto a second line? Not the same question as
   * "is there a draft": the radius stays a pill while a single line is typed, and
   * only relaxes once the box genuinely grows.
   *
   * Derived from the ROW COUNT the auto-grow measured, not from a height
   * comparison. The earlier version compared scrollHeight against a line height,
   * which latched true immediately: the empty field carries `white-space: nowrap`
   * for its placeholder, and an unwrapped line reports its full width as extra
   * scroll height. Counting rows is unambiguous.
   */
  const [rows, setRows] = React.useState(1)
  const multiline = rows > 1

  // Auto-grow to `maxRows`, then scroll. Recomputed on every value change so
  // deleting lines shrinks the bar back down.
  React.useEffect(() => {
    const node = textareaRef.current
    if (!node) return
    // Reset first, so shrinking is measured against the natural height and not
    // against whatever the field was last set to.
    node.style.height = "auto"
    const lineHeight = Number.parseFloat(getComputedStyle(node).lineHeight) || 26
    // `wrap` is off while empty (to keep the placeholder on one line), so only
    // trust scrollHeight when there IS a draft. `floor`, not `round`: a single
    // line whose scrollHeight carries a pixel of padding rounded up to 2 rows,
    // which grew the bar the moment you typed one character.
    const measured = value
      ? Math.max(1, Math.floor(node.scrollHeight / lineHeight))
      : 1
    const nextRows = Math.max(1, Math.min(measured, maxRows))
    node.style.height = `${nextRows * lineHeight}px`
    setRows(nextRows)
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
        // A floor equal to Figma's 56px, so entering the recording state cannot
        // shrink the bar. The waveform is shorter than the textarea it replaces,
        // and without a min-height the whole pill collapsed around it — the bar
        // must feel like a fixed object that changes contents, not one that
        // resizes under your thumb.
        //
        // And a CEILING, so a long draft cannot grow the bar up the screen and
        // start covering the conversation it belongs to. Past this the textarea
        // scrolls internally (its scrollbar is hidden).
        "max-h-44 min-h-14",
        // Radius relaxes ONLY once the draft actually wraps — not the moment you
        // start typing. A pill that squares off on the first keystroke reads as a
        // glitch; it should stay a pill until the box has a reason to grow.
        //
        "transition-[border-radius,opacity] duration-(--duration-base) ease-out",
        // `rounded-full`, not a fixed rem: the single-line bar must be a TRUE
        // pill, and any literal value under half its height leaves visible flat
        // edges on the caps. Once wrapped, a fixed 1.25rem is right — a
        // 158px-tall pill would look like a capsule, not a text box.
        //
        // `items-end` only while wrapped, so the controls sit with the last line
        // of a tall draft. Centred otherwise — including while RECORDING, where
        // `items-end` pinned the waveform low and let the pill close up.
        multiline
          ? "items-end rounded-[1.25rem]"
          : "items-center rounded-full",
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
          {/* One glyph, two jobs: the plus PIVOTS -45° into an ×, per Figma.
              An explicit `transform` rather than Tailwind's `-rotate-45`: that
              utility works through a CSS variable composed by Tailwind's own
              transform chain, which does not apply to an <svg>, so the class was
              present and computed to `none`. */}
          <Icon
            name="add"
            className="size-5 transition-transform duration-(--duration-base) ease-out"
            style={{ transform: recording ? "rotate(-45deg)" : "rotate(0deg)" }}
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
            // `py-0`, NOT `py-2`. MEASURED BUG (2026-08-12): the placeholder's
            // descenders were clipped on every load until the user typed and
            // deleted a character.
            //
            //   line-height 28 + padding 8 + 8 = 44px needed  (scrollHeight = 44)
            //   element height                 = 28px         (rows=1 + self-center)
            //   content box                    = 28 − 16 = 12px
            //
            // So the glyphs had 12px of a 28px line box and `overflow-hidden` ate
            // the rest, silently. Typing then deleting triggered the autosize
            // effect, which set an explicit height and hid the symptom — which is
            // exactly why it looked like a load-order bug rather than a box-model
            // one. Vertical centring is the flex parent's job (`items-center`);
            // padding here only starves the line box.
            "min-w-0 flex-1 resize-none self-center border-0 bg-transparent px-1 py-0",
            "text-body-lg outline-none placeholder:text-text-faint",
            "disabled:cursor-not-allowed",
            // The scrollbar is hidden, not absent: past `maxRows` the field still
            // scrolls, but a chrome scrollbar inside a floating glass pill looks
            // like a rendering artefact. The caret keeps the view in place.
            "[scrollbar-width:none] [&::-webkit-scrollbar]:hidden",
            // A long placeholder wraps a rows=1 textarea, making the bar three
            // lines tall before the user has typed anything. Truncate it with an
            // ellipsis while empty; once there is a draft, let it wrap.
            hasDraft
              ? "whitespace-pre-wrap text-text"
              : "overflow-hidden text-ellipsis whitespace-nowrap text-text-faint",
          )}
        />
      )}

      {/* Hidden once there is a draft: voice and text are two ways to say the
          same thing, and having typed, the mic is no longer the way out — it
          would discard what you wrote. Removing it also gives the growing
          textarea back its width. Recording swaps it for the waveform above. */}
      {hasVoice && !recording && !hasDraft && (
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
