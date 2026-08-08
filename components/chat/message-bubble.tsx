/**
 * MessageBubble — Figma: `MessageBubble` (COMPONENT_SET, 2 variants)
 *
 *   Role = User | Coach
 *
 * User bubbles are solid Ink; Coach bubbles sit on `bg-elevated`. The Coach
 * avatar — a blue circle with the sparkle glyph — is a sibling of the bubble,
 * not part of it, so a run of coach messages shows one avatar rather than a
 * column of them.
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
        "flex w-full items-end gap-2",
        isUser ? "justify-end" : "justify-start",
        className,
      )}
    >
      {!isUser && (
        // Keep the gutter even when the avatar is hidden, so a run of coach
        // messages stays aligned instead of stepping left.
        <span className="w-8 shrink-0 self-start">
          {showAvatar && <CoachAvatar size="sm" />}
        </span>
      )}

      <div className={cn("flex max-w-[80%] flex-col gap-1", isUser && "items-end")}>
        <div
          className={cn(
            "rounded-2xl px-3.5 py-2.5 text-body",
            isUser
              ? "rounded-br-md bg-ink text-on-ink"
              : "rounded-bl-md bg-bg-elevated text-text",
          )}
        >
          {children}
        </div>
        {citation && (
          <p className="text-caption text-text-faint">{citation}</p>
        )}
      </div>
    </div>
  )
}

export { MessageBubble }
