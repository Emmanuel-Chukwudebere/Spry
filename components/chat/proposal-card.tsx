/**
 * ProposalCard — Figma: `ProposalCard` (COMPONENT)
 *
 * Per the Figma CSS: 300 wide, radius 16, `bg-elevated`, 16px padding, 24px gap
 * between the details block and the actions.
 *   Top       12px gap: a `Mobile/Caption` label over the details
 *   Details   12px gap: the `Mobile/Body/Large` merchant on its OWN line, then a
 *             row with the CategoryChip on the left and AmountText on the right
 *   Actions   a 8px-gap COLUMN of three FULL-WIDTH Buttons(Small) —
 *             Confirm (Primary) · Edit (Ghost) · Reject (Destructive)
 *
 * ── REVIEW BEFORE SAVE ───────────────────────────────────────────────────────
 * This is the card between the AI's guess and the user's ledger. Nothing is
 * written until Confirm; the extraction is a proposal, not a result.
 *
 * The three actions are stacked and full-width rather than sitting in a row. That
 * is deliberate in the design and it is right: all three are real destinations,
 * they read in priority order top to bottom, and each is a full-width target on a
 * phone. Reject IS destructive here — it discards a captured transaction — so it
 * takes the danger fill, and its distance from Confirm at the far end of the stack
 * is what protects against a mistap.
 * ─────────────────────────────────────────────────────────────────────────────
 *
 * Enters with a fade + scale, because it appears mid-conversation and must not
 * still be arriving when the user reaches for Confirm.
 */
import * as React from "react"

import { cn } from "@/lib/utils"
import { Button } from "@/components/ui/button"
import { AmountText, type AmountDirection } from "@/components/money/amount-text"
import { CategoryChip, type CategoryRank } from "@/components/money/category-chip"

export type ProposalCardProps = {
  /** What was detected, e.g. "New transaction detected". */
  label?: string
  merchant: string
  /** Pre-formatted magnitude. */
  amount: string
  currency?: string
  direction?: AmountDirection
  category?: { name: string; icon?: React.ReactNode; rank?: CategoryRank }
  onConfirm?: () => void
  onEdit?: () => void
  onReject?: () => void
  className?: string
}

function ProposalCard({
  label = "New transaction detected",
  merchant,
  amount,
  currency = "₦",
  direction = "out",
  category,
  onConfirm,
  onEdit,
  onReject,
  className,
}: ProposalCardProps) {
  return (
    <div
      data-slot="proposal-card"
      className={cn(
        "flex w-full flex-col items-start gap-6 rounded-2xl bg-bg-elevated p-4",
        "motion-safe:animate-in motion-safe:fade-in motion-safe:zoom-in-95",
        "motion-safe:duration-200 motion-safe:ease-out",
        className,
      )}
    >
      <div className="flex w-full flex-col items-start gap-3">
        <p className="w-full text-caption text-text-muted">{label}</p>

        <div className="flex w-full flex-col items-start gap-3">
          {/* The merchant owns its own line — it is the longest string here, and
              sharing a row with the chip would truncate the one field the user
              most needs to recognise. */}
          <p className="w-full text-body-lg text-text">{merchant}</p>

          <div className="flex w-full min-w-0 items-center justify-between gap-1">
            {category && (
              // `tinted`, per Figma: this card's surface is already
              // `bg-elevated`, so the chip's default fill would vanish into it.
              <CategoryChip
                name={category.name}
                icon={category.icon}
                rank={category.rank}
                variant="pill"
              />
            )}
            <AmountText
              amount={amount}
              currency={currency}
              direction={direction}
              size="md"
            />
          </div>
        </div>
      </div>

      {/* Stacked and full-width, per Figma: three real destinations in priority
          order, each a full-width target on a phone. Reject's distance from
          Confirm is what protects against a mistap. */}
      <div className="flex w-full flex-col gap-2">
        <Button variant="primary" size="sm" onClick={onConfirm} className="w-full">
          Confirm
        </Button>
        <Button variant="ghost" size="sm" onClick={onEdit} className="w-full">
          Edit
        </Button>
        <Button
          variant="destructive"
          size="sm"
          onClick={onReject}
          className="w-full"
        >
          Reject
        </Button>
      </div>
    </div>
  )
}

export { ProposalCard }
