/**
 * ProposalCard — Figma: `ProposalCard` (COMPONENT)
 *
 * Per the Figma CSS: radius 16, `bg-elevated`, 1px `border`, 16px padding, 24px
 * gap between the details block and the actions.
 *   Label     `Mobile/Caption` / `text-muted` — "New transaction detected"
 *   Info row  a `Mobile/Body/Large` merchant (flex-1) beside a CategoryChip
 *   Amount    AmountText, right-aligned
 *   Actions   Confirm / Edit / Reject
 *
 * ── REVIEW BEFORE SAVE ───────────────────────────────────────────────────────
 * This is the card that stands between the AI's guess and the user's ledger.
 * Everything the model inferred — merchant, amount, category — is shown as
 * EDITABLE-looking data, and nothing is written until Confirm. The extraction is
 * a proposal, not a result, and the card has to look like one.
 *
 * Confirm is the Primary; Reject is a quiet ghost rather than a destructive red.
 * Rejecting a bad guess is the normal, expected path — it costs nothing and
 * deletes nothing — so styling it as a danger would make the safe action feel
 * risky and push people toward accepting wrong data.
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
        "flex w-full flex-col items-start gap-6 rounded-2xl",
        "border border-border bg-bg-elevated p-4",
        "motion-safe:animate-in motion-safe:fade-in motion-safe:zoom-in-95",
        "motion-safe:duration-200 motion-safe:ease-out",
        className,
      )}
    >
      <div className="flex w-full flex-col items-start gap-3">
        <p className="w-full text-caption text-text-muted">{label}</p>

        <div className="flex w-full flex-col items-end gap-3">
          <div className="flex w-full min-w-0 items-center gap-1">
            <span className="min-w-0 flex-1 truncate text-body-lg text-text">
              {merchant}
            </span>
            {category && (
              <CategoryChip
                name={category.name}
                icon={category.icon}
                rank={category.rank}
              />
            )}
          </div>

          <AmountText
            amount={amount}
            currency={currency}
            direction={direction}
            size="md"
          />
        </div>
      </div>

      <div className="flex w-full items-center gap-2">
        <Button variant="primary" size="sm" onClick={onConfirm} className="flex-1">
          Confirm
        </Button>
        <Button variant="ghost" size="sm" onClick={onEdit}>
          Edit
        </Button>
        {/* Ghost, not destructive: rejecting a wrong guess is the expected path
            and destroys nothing. Styling it as danger would make the safe choice
            look risky. */}
        <Button variant="ghost" size="sm" onClick={onReject}>
          Reject
        </Button>
      </div>
    </div>
  )
}

export { ProposalCard }
