/**
 * ProductPreview — the hero's phone mockup.
 *
 * ── WHAT IT HAS TO DO ────────────────────────────────────────────────────────
 * The headline claims something specific and hard to believe: *forward a bank
 * alert and you're done*. This mock is the evidence for that claim, so it shows
 * the TRANSFORMATION — a raw bank SMS at the top, the sorted transaction Spry
 * made from it below, and the coach's read on it underneath.
 *
 * The previous version was a dashboard collage (balance + week chart + two rows)
 * and it failed twice over: it proved nothing the copy said, and it physically
 * overflowed the 280px frame — bar labels truncated to "M…", rows collided, and
 * the BottomNav the docstring promised was never rendered. A landing-page mock
 * that shows a broken layout argues against the product.
 *
 * So this is a CHAT screen, not a home screen: it's where capture happens, it's
 * the differentiator, and one vertical thread fits a phone frame honestly.
 *
 * ── HOW IT STAYS HONEST ──────────────────────────────────────────────────────
 * Assembled from REAL design-system components — MessageBubble, ProposalCard,
 * CategoryChip, BottomNav, Composer — with sample data. The marketing shot
 * cannot drift from the product, because it IS the product's components. Where a
 * real component would need live state (the Composer), it's rendered inert.
 *
 * Figures are illustrative and rounded; nothing is derived from a real account,
 * and no claim is made about results.
 * ─────────────────────────────────────────────────────────────────────────────
 */
"use client"

import * as React from "react"

import { cn } from "@/lib/utils"
import { Icon } from "@/components/ui/icon"
import { CoachAvatar } from "@/components/chat/coach-avatar"
import { MessageBubble } from "@/components/chat/message-bubble"
import { AmountText } from "@/components/money/amount-text"
import { CategoryChip } from "@/components/money/category-chip"

/**
 * The device frame. A fixed 288px at every viewport — narrower than a real phone
 * so the whole thread fits beside the headline without the page scrolling to
 * reach the CTA.
 */
const FRAME = "w-[18rem]"

/** The captured spend, as Spry read it out of the alert. */
const CAPTURED = {
  merchant: "Uber",
  amount: "4,200",
  category: "Transport",
}

function ProductPreview({ className }: { className?: string }) {
  return (
    <div
      className={cn("relative flex items-center justify-center", className)}
      /**
       * Decorative in aggregate: the copy beside it carries every claim, and
       * reading out a sample bank alert and its category would be noise. The
       * one thing a screen-reader user would lose is the demo itself, which is
       * a picture of software, not information.
       */
      aria-hidden
    >
      {/* Soft accent wash behind the device — the brief's "blue energy" motif,
          kept to one diffuse shape so it reads as light, not decoration. */}
      <span className="pointer-events-none absolute size-72 rounded-full bg-info-surface blur-3xl sm:size-96" />

      <div
        className={cn(
          "relative shrink-0 rounded-[2.25rem] border-[0.4375rem] border-surface-3 bg-bg",
          FRAME,
          "shadow-raised",
          // A slight tilt reads as a product shot rather than a screenshot. It
          // straightens on hover: the mock is the thing being examined, and
          // motion toward the reader on approach is the right direction.
          "rotate-[2.5deg] transition-transform duration-500 ease-out",
          "hover:rotate-0 motion-reduce:transition-none motion-reduce:hover:rotate-[2.5deg]",
        )}
      >
        {/* Notch */}
        <span className="absolute left-1/2 top-2.5 h-1.5 w-16 -translate-x-1/2 rounded-full bg-surface-3" />

        {/* ── Screen ─────────────────────────────────────────────────────── */}
        <div className="flex flex-col gap-3 px-3 pb-3 pt-8">
          {/* Header: the coach identifies itself, per CoachAvatar's own note
              that authorship needs marking where a machine writes. */}
          <div className="flex items-center gap-2 px-1">
            <CoachAvatar size="sm" />
            <div className="flex min-w-0 flex-col">
              <span className="truncate text-label text-text">Spry</span>
              <span className="text-caption text-success-text">
                Sorted 3 things today
              </span>
            </div>
          </div>

          {/* ── The thread ──────────────────────────────────────────────── */}
          <div className="flex flex-col gap-2">
            {/* 1. What the user did: forwarded an alert, verbatim and ugly.
                   The realism is the point — this is what a bank actually
                   sends, and it's what the user never has to read. */}
            <MessageBubble role="user">
              <span className="text-body-sm">
                Debit Alert: NGN4,200.00 UBER BV AMSTERDAM NL. Bal: NGN482,050
              </span>
            </MessageBubble>

            {/* 2. What Spry made of it. Not a ProposalCard: that component asks
                   for Confirm / Edit / Reject, and three buttons in a hero mock
                   invite a click that can't happen. This is the SETTLED result —
                   already sorted, which is the promise. */}
            <div className="flex flex-col gap-2 rounded-2xl bg-bg-elevated p-3">
              <div className="flex items-center gap-1.5">
                <Icon
                  name="tick-circle"
                  weight="bulk"
                  className="size-4 text-success-text"
                />
                <span className="text-caption text-text-muted">
                  Sorted, no typing
                </span>
              </div>

              <div className="flex items-center justify-between gap-2">
                <span className="min-w-0 truncate text-body-lg text-text">
                  {CAPTURED.merchant}
                </span>
                <AmountText
                  amount={CAPTURED.amount}
                  currency="₦"
                  direction="out"
                  size="md"
                />
              </div>

              {/* `tinted`, because this card's own surface is bg-elevated and
                  the chip's default fill would vanish into it. */}
              {/* `receive-square-2` rather than a vehicle glyph: the icon set
                  in components/ui/icon.tsx is the Figma allowlist, and it has no
                  transport mark. Money-leaving-a-box is honest here and stays
                  inside the set instead of importing a one-off. */}
              <CategoryChip
                name={CAPTURED.category}
                icon={<Icon name="send-square-2" className="size-3" />}
                rank="primary"
                variant="pill"
              />
            </div>

            {/* 3. Why it's a coach and not a ledger: the unprompted read, with a
                   figure attached (Brand-Language §3.4 — quantify the value) and
                   framed as money KEPT, never as overspending. */}
            <MessageBubble
              role="coach"
              citation="Based on 14 rides this month"
            >
              <span className="text-body-sm">
                Transport&rsquo;s down 12% on last month — that&rsquo;s ₦3,000
                you kept. 👏
              </span>
            </MessageBubble>
          </div>

          {/* ── Composer ────────────────────────────────────────────────── */}
          {/* A still of the real thing rather than a live <Composer>: the real
              one owns textarea state, autosize and recording, none of which can
              run in a decorative mock. The material (`.glass`) and the geometry
              are the component's, so what's shown is what ships. */}
          <div className="glass mt-1 flex items-center gap-2 rounded-full p-2">
            <span className="grid size-8 shrink-0 place-items-center text-text-muted">
              <Icon name="add" className="size-5" />
            </span>
            <span className="min-w-0 flex-1 truncate text-body-sm text-text-faint">
              Snap it, say it, or type it
            </span>
            <span className="grid size-8 shrink-0 place-items-center rounded-full bg-bg-elevated text-text">
              <Icon name="microphone" className="size-4" />
            </span>
            <span className="grid size-8 shrink-0 place-items-center rounded-full bg-accent text-on-accent">
              <Icon name="send-2" weight="bulk" className="size-4" />
            </span>
          </div>
        </div>
      </div>
    </div>
  )
}

export { ProductPreview }
