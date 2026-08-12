/**
 * workers/email-inbound/src/recipient.ts — who is this message for?
 *
 * Split out of index.ts for ONE reason: it is the piece with security-relevant
 * branching, and it is the only piece testable without the Workers runtime.
 * `index.ts` references `ForwardableEmailMessage` / `ExecutionContext`, globals
 * that exist only under @cloudflare/workers-types — which is why the root
 * tsconfig excludes `workers/`. A test importing index.ts would drag those
 * globals into the app's typecheck and fail. This file names no Cloudflare type,
 * so `tests/ingest-email.test.ts` can import it directly.
 */

/**
 * ── WHY THREE OUTCOMES AND NOT TWO ───────────────────────────────────────────
 * Cloudflare Email Routing has NO wildcard matcher: a rule's matcher is either
 * `literal` (one exact address) or `all` (the zone catch-all). Verified against
 * the live API on 2026-08-12. There is no `u-*@in.usespry.xyz` pattern, and
 * per-user literal rules would cap Spry at the 200-rules-per-zone limit while
 * forcing the app to hold a Cloudflare token at signup.
 *
 * So the catch-all routes the whole zone here, which means this Worker also sees
 * mail for the APEX — including every typo and spam probe to usespry.xyz. Those
 * must keep behaving exactly as they did before the catch-all moved: silently
 * dropped. Rejecting them would turn a silent drop into a bounce for every piece
 * of spam the domain receives, and make the zone noisier than it was.
 *
 *   'drop'    → not our inbound domain (apex, or any other host). Silently
 *               ignore, preserving the previous `drop` catch-all behaviour.
 *   'reject'  → ON the inbound domain but the alias is malformed. Bounce, so a
 *               user who mistypes their own alias finds out.
 *   { alias } → a well-formed alias.
 */
export type Recipient =
  | { kind: 'alias'; alias: string }
  | { kind: 'reject' }
  | { kind: 'drop' }

export function classifyRecipient(to: string, domain: string): Recipient {
  const at = to.lastIndexOf('@')
  if (at === -1) return { kind: 'drop' }

  const local = to.slice(0, at).trim().toLowerCase()
  const host = to.slice(at + 1).trim().toLowerCase()

  // Anything not on the inbound subdomain is none of this Worker's business.
  if (host !== domain.toLowerCase()) return { kind: 'drop' }

  /**
   * Strip a plus-suffix. `u-abc+statements@…` must resolve to `u-abc`, because
   * users will invent sub-addresses to organise their own forwarding rules and
   * would silently lose the mail otherwise.
   */
  const plus = local.indexOf('+')
  const base = plus === -1 ? local : local.slice(0, plus)

  // Same shape the DB CHECK enforces. Reject early rather than round-trip.
  return /^u-[a-f0-9]{12,}$/.test(base) ? { kind: 'alias', alias: base } : { kind: 'reject' }
}
