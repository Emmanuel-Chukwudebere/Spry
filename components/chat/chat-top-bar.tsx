/**
 * ChatTopBar — the Coach surface's header.
 *
 * Carries the THREAD TITLE and two controls. Nothing that changes while you watch.
 *
 * ── NO BACK BUTTON HERE, DELIBERATELY ────────────────────────────────────────
 * `BottomNav` already owns going back: its `Back` variant swaps the Composer row
 * for a 56×56 glass pill beside a narrowed tab row, and its own comment states the
 * rule — "Back belongs at thumb height with the rest of the nav", explicitly not in
 * a top bar. A back arrow up here would be a second, worse answer to the same
 * question, at the far end of the reach.
 *
 * That also fits how chat opens: the thread EXPANDS from the Composer as a modal
 * over the current screen, so leaving it is a dismiss gesture and a nav-level
 * control, not a header affordance.
 *
 * ── WHAT THIS USED TO BE (2026-08-12) ────────────────────────────────────────
 * The first version put the coach's live state here — "Thinking…", "Reading your
 * receipt…" — across four `Status` variants, with the brand mark and the name
 * "Spry". All three were wrong:
 *
 *   · The status is EPHEMERAL and this bar is permanent chrome. It now lives in
 *     the thread as `ActivityLine`, where it also becomes part of the transcript —
 *     which is the audit trail for an agent that can write to the ledger.
 *   · "Spry" is redundant. The user knows which app they opened.
 *   · The mark had nothing to do once the status left.
 *
 * What a persistent header genuinely needs is the one thing the thread cannot show
 * you: WHICH conversation this is. That matters as soon as history persists —
 * without a title, "Past conversations" is a list of indistinguishable rows.
 *
 * Glass, because messages scroll under it: `.glass` is the composed material from
 * globals.css, not a bare `backdrop-blur`.
 */
"use client"

import * as React from "react"

import { cn } from "@/lib/utils"
import { Icon } from "@/components/ui/icon"
import { IconButton } from "@/components/ui/icon-button"
import { ActionMenuItem, ContextMenu, MenuSeparator } from "@/components/ui/menu"

export type ChatTopBarProps = {
  /**
   * The thread's title. Generated from the first exchange, renameable from the
   * overflow menu. Falls back to "New conversation" before there is anything to
   * summarise — never to "Spry", which tells the user nothing.
   */
  title?: string
  /**
   * `add` — starts a fresh thread.
   *
   * NOT "clear the chat": with history persisted the current thread is KEPT and a
   * new one begins, so nothing the coach told you is destroyed by a mis-tap. The
   * old thread stays reachable from the overflow menu. Disabled when the thread is
   * already empty, since there would be nothing to leave behind.
   */
  onNewThread?: () => void
  /** Thread is empty — `add` has nothing to do, so it is disabled. */
  isEmpty?: boolean
  /** Menu: jump to the history list. */
  onHistory?: () => void
  /** Menu: rename this thread. */
  onRename?: () => void
  /**
   * Menu: export the transcript. Unlimited history + export is a paid feature, so
   * pass `canExport={false}` on free and the item routes to the paywall instead.
   */
  onExport?: () => void
  canExport?: boolean
  /** Menu: delete this thread. Destructive — the caller must confirm first. */
  onDelete?: () => void
  className?: string
}

function ChatTopBar({
  title = "New conversation",
  onNewThread,
  isEmpty = false,
  onHistory,
  onRename,
  onExport,
  canExport = true,
  onDelete,
  className,
}: ChatTopBarProps) {
  const hasMenu = Boolean(onHistory || onRename || onExport || onDelete)
  const [menuOpen, setMenuOpen] = React.useState(false)

  /** Every row closes the menu, then acts. A menu left open over a changed thread
   *  is stale by the time the user looks back at it. */
  const run = (fn: () => void) => {
    setMenuOpen(false)
    fn()
  }

  /**
   * Dismiss on outside click and on Escape. Without these the only way out is to
   * pick a row, which turns a menu into a commitment.
   */
  const menuRef = React.useRef<HTMLDivElement>(null)
  React.useEffect(() => {
    if (!menuOpen) return
    const onPointer = (e: PointerEvent) => {
      if (!menuRef.current?.contains(e.target as Node)) setMenuOpen(false)
    }
    const onKey = (e: KeyboardEvent) => {
      if (e.key === "Escape") setMenuOpen(false)
    }
    // `pointerdown`, not `click`: dismissal should feel immediate, and a click
    // listener fires after the press has already visibly done nothing.
    document.addEventListener("pointerdown", onPointer)
    document.addEventListener("keydown", onKey)
    return () => {
      document.removeEventListener("pointerdown", onPointer)
      document.removeEventListener("keydown", onKey)
    }
  }, [menuOpen])

  return (
    <header
      data-slot="chat-top-bar"
      className={cn(
        // Padding matches TopBar's measured 8px so the two headers read as one
        // family; the safe-area max() handles a notch without a flat 60px.
        "glass flex items-center gap-1 p-2 pt-[max(0.5rem,env(safe-area-inset-top))]",
        // `relative z-30` on the HEADER, not just the menu. `.glass` sets
        // `isolation: isolate`, which makes each bar its own stacking context — so
        // a z-index on the menu inside cannot lift it above a LATER sibling header.
        // Raising the header itself is what puts the open menu over what follows.
        "relative",
        menuOpen && "z-30",
        className,
      )}
    >
      {/* Truncates rather than wraps: a two-line header would shift the thread. */}
      <h1 className="min-w-0 flex-1 truncate px-2 text-label text-text">{title}</h1>

      {onNewThread && (
        <IconButton
          variant="ghost"
          size="md"
          label="New conversation"
          onClick={onNewThread}
          disabled={isEmpty}
        >
          {/*
            `message-text`, not `add`. The Composer's attach control is already a
            `+` that pivots into an ×, and the two sat on screen together meaning
            two different things. A speech bubble says "another conversation", which
            is what this actually does.
          */}
          <Icon name="message-text" className="size-5" />
        </IconButton>
      )}

      {hasMenu && (
        <div ref={menuRef} className="relative">
          <IconButton
            variant="ghost"
            size="md"
            label="Conversation options"
            aria-haspopup="menu"
            aria-expanded={menuOpen}
            onClick={() => setMenuOpen((v) => !v)}
          >
            <Icon name="more" className="size-5" />
          </IconButton>

          {/*
            The DS's own ContextMenu — documented as exactly this: "a Menu of
            ActionMenuItems, triggered from an IconButton(more)". ActionMenuItem,
            not MenuItem: these DO things rather than select a value, so no row
            shows a tick.
          */}
          {menuOpen && (
            <ContextMenu className="absolute right-0 top-full z-50 mt-1">
              {onHistory && (
                <ActionMenuItem icon="message-text" onClick={() => run(onHistory)}>
                  Past conversations
                </ActionMenuItem>
              )}
              {onRename && (
                // `document-text`, not an `edit` pencil — that glyph is not in the
                // ICONS allowlist, and inventing one breaks the icon-drift check.
                <ActionMenuItem icon="document-text" onClick={() => run(onRename)}>
                  Rename
                </ActionMenuItem>
              )}
              {onExport && (
                <ActionMenuItem
                  // The lock IS the icon when export is gated: the action exists,
                  // the plan is what is missing. Framed as "unlock", never "denied".
                  icon={canExport ? "receive-square-2" : "lock"}
                  onClick={() => run(onExport)}
                >
                  Export as text
                </ActionMenuItem>
              )}
              {onDelete && (
                <>
                  <MenuSeparator />
                  <ActionMenuItem
                    destructive
                    icon="close-circle"
                    onClick={() => run(onDelete)}
                  >
                    Delete conversation
                  </ActionMenuItem>
                </>
              )}
            </ContextMenu>
          )}
        </div>
      )}
    </header>
  )
}

export { ChatTopBar }
