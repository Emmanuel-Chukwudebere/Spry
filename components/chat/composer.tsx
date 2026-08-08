/**
 * Composer / ChatInput — Figma: `Composer` (COMPONENT_SET, 6 variants)
 *
 *   State = Idle | Focus | Typing | Recording | Sending | Disabled
 *
 * The primary capture surface: everything the user tells Spry — a question, an
 * expense, a photo, a voice note — enters here and pairs with ProposalCard for
 * review-before-save.
 *
 * Two behaviours the spec calls out explicitly, because getting them wrong makes
 * the bar feel broken:
 *   • Send is always VISIBLE, disabled until there's input — a control that
 *     appears mid-typing moves the other controls under the user's thumb.
 *   • Sending does not disable the bar; the spinner replaces the send glyph in
 *     place, so the composer never goes dead while a request is in flight.
 */
"use client"

import * as React from "react"
import { Camera, Loader2, Send } from "lucide-react"

import { cn } from "@/lib/utils"
import { IconButton } from "@/components/ui/icon-button"
import { VoiceButton } from "@/components/chat/voice-button"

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
  /** Show the attach (camera) control. */
  hasAttach?: boolean
  /** Show the voice control. */
  hasVoice?: boolean
  onAttach?: () => void
  onVoiceStart?: () => void
  onVoiceStop?: () => void
  /** Max rows before the textarea scrolls instead of growing. */
  maxRows?: number
  className?: string
}

function Composer({
  value,
  onValueChange,
  onSubmit,
  state = "idle",
  placeholder = "Ask your coach or log an expense",
  hasAttach = true,
  hasVoice = true,
  onAttach,
  onVoiceStart,
  onVoiceStop,
  maxRows = 6,
  className,
}: ComposerProps) {
  const textareaRef = React.useRef<HTMLTextAreaElement>(null)

  const sending = state === "sending"
  const recording = state === "recording"
  const disabled = state === "disabled"
  const canSend = value.trim().length > 0 && !sending && !disabled

  // Auto-grow to `maxRows`, then scroll. Recomputed on every value change so
  // deleting lines shrinks the bar back down.
  React.useEffect(() => {
    const node = textareaRef.current
    if (!node) return
    node.style.height = "auto"
    const lineHeight = Number.parseFloat(getComputedStyle(node).lineHeight) || 22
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
        "flex items-end gap-2 rounded-3xl border border-border bg-bg-elevated p-2",
        "transition-colors duration-150",
        "focus-within:border-focus-ring focus-within:ring-2 focus-within:ring-focus-ring/25",
        disabled && "opacity-50",
        className,
      )}
    >
      {hasAttach && (
        <IconButton
          type="button"
          variant="ghost"
          size="sm"
          label="Attach a photo or receipt"
          onClick={onAttach}
          // Dim the secondary controls while recording so the mic is the focus.
          disabled={disabled || sending || recording}
        >
          <Camera />
        </IconButton>
      )}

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
          "min-w-0 flex-1 resize-none self-center border-0 bg-transparent px-1.5 py-2",
          "text-body text-text outline-none placeholder:text-text-faint",
          "disabled:cursor-not-allowed",
        )}
      />

      {hasVoice && !canSend && (
        <VoiceButton
          state={recording ? "recording" : "idle"}
          onStart={onVoiceStart}
          onStop={onVoiceStop}
          disabled={disabled || sending}
        />
      )}

      <IconButton
        type="submit"
        variant="filled"
        tone="accent"
        size="sm"
        label={sending ? "Sending" : "Send"}
        // Always present, disabled until there's something to send.
        disabled={!canSend}
      >
        {sending ? <Loader2 className="animate-spin" /> : <Send />}
      </IconButton>
    </form>
  )
}

export { Composer }
