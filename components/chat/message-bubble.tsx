/**
 * MessageBubble — Figma: `MessageBubble` (COMPONENT_SET, 2 variants)
 *
 *   Role = User | Coach
 *
 * Per the Figma CSS: `inline-flex` column, 12px/16px padding, radius 16 all
 * round — NO tail or asymmetric corner.
 *   User   `primary` fill / `on-primary` body, no gap (body only)
 *   Coach  `bg-elevated` fill / `text` body, 8px gap, with an optional
 *          `Mobile/Caption` citation in `text-faint` beneath
 *
 * Body is `Mobile/Body/Large` in both.
 *
 * The Coach avatar is a SIBLING of the bubble, not part of it, so a run of coach
 * messages shows one avatar rather than a column of them.
 */
import * as React from "react"

import { cn } from "@/lib/utils"
import { CoachAvatar } from "@/components/chat/coach-avatar"

export type MessageRole = "user" | "coach"

export type MessageBubbleProps = {
  role: MessageRole
  children: React.ReactNode
  /** Source note under the bubble, e.g. "Based on 12 transactions". */
  citation?: string
  /** Hide the coach avatar for consecutive messages from the same speaker. */
  showAvatar?: boolean
  className?: string
}

function MessageBubble({
  role,
  children,
  citation,
  showAvatar = true,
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
      {!isUser && (
        // Keep the gutter even when the avatar is hidden, so a run of coach
        // messages stays aligned instead of stepping left.
        <span className="w-8 shrink-0">
          {showAvatar && <CoachAvatar size="sm" />}
        </span>
      )}

      <div
        className={cn(
          "inline-flex max-w-[80%] flex-col items-start rounded-2xl px-4 py-3",
          isUser ? "bg-ink text-on-ink" : "gap-2 bg-bg-elevated text-text",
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
