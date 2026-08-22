/**
 * AttachmentTray — Figma: `AttachmentTray` · 418:6694
 *
 * The picker behind the Composer's attach control. That trigger was already
 * specified — `twotone/add` PIVOTS -45° into an × rather than swapping glyph, so the
 * thing you opened is visibly the thing you close (composer.tsx:204).
 *
 * NOT `AttachmentPreview`, which shows a file ALREADY chosen. This is the chooser.
 *
 * ── SHAPE: A SHEET, NOT A DROPDOWN (2026-08-13) ───────────────────────────────
 * Rises from the bottom over a dimmed thread, with a grab handle and a titled
 * header carrying a close button. Two zones, per the reference:
 *
 *   · a 3-up GRID of the immediate device sources (Camera · Photos · Files) — one
 *     tap each, no second line needed, and a grid puts all three at thumb height
 *     instead of stacking them into a list you have to read;
 *   · a grouped ROW BLOCK for the two email channels, which need a right-hand value
 *     and a chevron because each opens something rather than acting immediately.
 *
 * Glass IS right here after all: it rises OVER the thread, and messages remain
 * visible behind it, so the material has something to reveal. (An earlier revision
 * made it opaque on the assumption it was a stationary panel — it is not; it
 * overlays scrolling content, which is exactly the Never list's criterion.)
 *
 * ── TWO EMAIL CHANNELS, NOT ONE ──────────────────────────────────────────────
 * Forwarding a STATEMENT and forwarding an ALERT are different jobs and the user
 * thinks of them differently:
 *
 *   Transaction email  a single debit/credit alert. Instant, one transaction, the
 *                      everyday case — most users have dozens sitting in an inbox.
 *   Bank statement     a period export, many transactions at once, often a PDF, and
 *                      the one that can arrive password-protected (in which case
 *                      Spry proposes routes out and never asks for the password).
 *
 * Both land on the same alias; separating them sets the right expectation about what
 * comes back — one row versus a batch to review.
 */
"use client"

import * as React from "react"

import { cn } from "@/lib/utils"
import { Icon, type IconName } from "@/components/ui/icon"
import { IconButton } from "@/components/ui/icon-button"

type Tile = {
  key: "camera" | "photos" | "files"
  icon: IconName
  label: string
}

const TILES: Tile[] = [
  { key: "camera", icon: "camera", label: "Camera" },
  { key: "photos", icon: "gallery", label: "Photos" },
  { key: "files", icon: "document-text", label: "Files" },
]

export type AttachmentTrayProps = {
  /** The user's inbound alias, shown as the value on both email rows. */
  alias?: string
  onCamera?: () => void
  onPhotos?: () => void
  onFiles?: () => void
  /** A single debit/credit alert — one transaction, instantly. */
  onTransactionEmail?: () => void
  /** A period export — many transactions to review. */
  onStatementEmail?: () => void
  onClose?: () => void
  className?: string
}

function AttachmentTray({
  alias,
  onCamera,
  onPhotos,
  onFiles,
  onTransactionEmail,
  onStatementEmail,
  onClose,
  className,
}: AttachmentTrayProps) {
  const tileHandlers: Record<Tile["key"], (() => void) | undefined> = {
    camera: onCamera,
    photos: onPhotos,
    files: onFiles,
  }

  /** Shortened alias for the row's right-hand value — the full one never fits. */
  const aliasShort = alias ? alias.split("@")[0] : undefined

  const row = (
    icon: IconName,
    label: string,
    value: string | undefined,
    onClick: (() => void) | undefined,
    last: boolean,
  ) => (
    <button
      type="button"
      role="menuitem"
      onClick={onClick}
      className={cn(
        "flex w-full items-center gap-3 px-4 py-3.5 text-left",
        "transition-colors duration-(--duration-fast) ease-out hover:bg-surface-3",
        "focus-visible:outline-2 focus-visible:-outline-offset-2 focus-visible:outline-focus-ring",
      )}
    >
      <Icon name={icon} className="size-5 shrink-0 text-text" />
      <span className="min-w-0 flex-1 truncate text-body-lg text-text">{label}</span>
      {value && (
        <span className="shrink-0 truncate text-body text-text-muted">{value}</span>
      )}
      <Icon name="arrow-right" className="size-4 shrink-0 text-text-faint" />
    </button>
  )

  return (
    <div
      data-slot="attachment-tray"
      role="menu"
      aria-label="Add to this conversation"
      className={cn(
        // Glass: it rises OVER the thread, so the material has something to reveal.
        // Rounded at the top only — it is anchored to the bottom edge.
        "glass flex flex-col gap-4 rounded-t-[28px] px-4 pb-5 pt-2.5",
        className,
      )}
    >
      {/* Grab handle: says "this is draggable" before the user tries, and gives the
          sheet a top edge that is not just a border. */}
      <span
        aria-hidden
        className="mx-auto h-1 w-9 shrink-0 rounded-full bg-border-strong"
      />

      <header className="flex items-center gap-2">
        {/* `ghost`, not `quiet` — IconButton's axis is filled | ghost. */}
        {onClose && (
          <IconButton variant="ghost" size="md" label="Close" onClick={onClose}>
            <Icon name="close-circle" className="size-5" />
          </IconButton>
        )}
        {/* Centred title with the close button on the left, per the reference. The
            spacer keeps it optically centred rather than shifted by the button. */}
        <h2 className="flex-1 text-center text-label-lg text-text">Add to Spry</h2>
        {onClose && <span aria-hidden className="size-10 shrink-0" />}
      </header>

      {/* Zone 1 — device sources. A grid, because each is one tap with no second
          line, and three tiles side by side all sit at thumb height. */}
      <div className="grid grid-cols-3 gap-2.5">
        {TILES.map((t) => (
          <button
            key={t.key}
            type="button"
            role="menuitem"
            onClick={tileHandlers[t.key]}
            className={cn(
              "flex flex-col items-center justify-center gap-2 rounded-2xl bg-surface-2 py-5",
              "transition-[background-color,transform] duration-(--duration-fast) ease-out",
              "hover:bg-surface-3 active:scale-[0.97] active:duration-(--duration-press)",
              "focus-visible:outline-2 focus-visible:outline-offset-2 focus-visible:outline-focus-ring",
            )}
          >
            <Icon name={t.icon} className="size-6 text-text" />
            <span className="text-body-lg text-text">{t.label}</span>
          </button>
        ))}
      </div>

      {/* Zone 2 — the email channels, grouped. `overflow-hidden` clips each row's
          hover fill to the block's radius; without it a square fill spills past the
          corners (measured on the earlier build). */}
      <div className="flex flex-col overflow-hidden rounded-2xl bg-surface-2">
        {row(
          "sms",
          "Transaction email",
          aliasShort ?? "Set up",
          onTransactionEmail,
          false,
        )}
        <span aria-hidden className="mx-4 h-px bg-border" />
        {row(
          "document-text",
          "Bank statement",
          aliasShort ?? "Set up",
          onStatementEmail,
          true,
        )}
      </div>
    </div>
  )
}

export { AttachmentTray }
