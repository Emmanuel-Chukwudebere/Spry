/**
 * MessageBubble — Figma: `MessageBubble` (COMPONENT_SET, 2 variants)
 *
 *   Role = User | Coach
 *
 * Per the Figma CSS: `inline-flex` column, 12px/16px padding, radius 16 all
 * round — NO tail or asymmetric corner.
 *   User   `primary` fill / `on-primary` body, no gap (body only)
 *   Coach  NO FILL / `text` body, 8px gap, with an optional
 *          `Mobile/Caption` citation in `text-faint` beneath
 *
 * Body is `Mobile/Body/Large` in both.
 *
 * ── WHY ONLY THE USER'S SIDE IS FILLED (settled 2026-08-12) ───────────────────
 * Only ONE side needs a fill for authorship to be legible: the user's own words
 * sit in a solid ink bubble, and the coach simply speaks on the page. Three
 * reasons it is the coach that loses the fill:
 *
 *   1. The coach talks far more than the user, and a tinted panel behind every
 *      reply turns the thread into a stack of cards.
 *   2. Rich content (ProposalCard, charts) renders as a SIBLING in the thread on
 *      `surface`/`bg-elevated`. A tinted bubble directly above a tinted card reads
 *      as two stacked panels rather than speech followed by an artefact.
 *   3. The user's message is the deliberate act worth marking; the coach's reply
 *      is the ambient voice of the app.
 *
 * Horizontal padding goes with the fill: without a background, `px-4` would push
 * the coach's text off the thread's left margin, since unboxed text aligns to the
 * margin itself. Vertical padding stays so successive replies do not collide.
 *
 * `TypingIndicator` follows the same rule — it is the coach mid-sentence, so it
 * cannot carry a pill the finished sentence does not.
 *
 * No avatar. Figma's bubble is the bubble alone, and in a two-party thread the
 * sides already say who is speaking — an avatar beside every coach reply is
 * repetition that costs horizontal space on a phone. The coach mark belongs on
 * surfaces where authorship is genuinely ambiguous: the chat header, and the
 * InsightCard where a machine-written sentence sits among the user's own data.
 */
import * as React from "react"

import { cn } from "@/lib/utils"

export type MessageRole = "user" | "coach"

export type MessageBubbleProps = {
  role: MessageRole
  children: React.ReactNode
  /** Source note under the bubble, e.g. "Based on 12 transactions". */
  citation?: string
  className?: string
}

function MessageBubble({
  role,
  children,
  citation,
  className,
}: MessageBubbleProps) {
  const isUser = role === "user"

  return (
    <div
      data-slot="message-bubble"
      data-role={role}
      className={cn(
        "flex w-full items-start gap-2",
        isUser ? "justify-end" : "justify-start",
        className,
      )}
    >
      <div
        className={cn(
          "inline-flex max-w-[80%] flex-col items-start rounded-2xl py-3",
          isUser
            ? "bg-ink px-4 text-on-ink"
            : // No fill, so no horizontal padding — unboxed text aligns to the
              // thread margin, not to a phantom container edge.
              "gap-2 text-text",
        )}
      >
        <div className="w-full text-body-lg">{children}</div>
        {citation && !isUser && (
          <p className="text-caption text-text-faint">{citation}</p>
        )}
      </div>
    </div>
  )
}

export { MessageBubble }
