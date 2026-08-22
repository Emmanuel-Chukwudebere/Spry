/**
 * lib/ingest/locked-pdf.ts — what Spry says when a password-protected statement arrives.
 *
 * ── THE TWO CONSTRAINTS, BOTH FROM THE USER ──
 *   1. *"no, we can not ask for password, it is sensitive"* — Spry NEVER requests a statement
 *      password. Not optionally, not "if you'd like". Asking normalises handing bank
 *      credentials to a third party, and the day Spry asks is the day a phishing clone can
 *      ask too and look identical. The refusal is the security feature.
 *   2. *"don't decline silently, propose a solution rather from the locked PDFs to the user."*
 *
 * Those pull in opposite directions only if you think the password is the way in. It is not:
 * every route below reaches the same data without it.
 *
 * ── WHAT WAS ACTUALLY BROKEN ──
 * `processInboundEmail` already detected the encrypted attachment, stored the capture as
 * `locked`, and returned `outcome: 'locked'` with the filenames. But NOTHING consumed that
 * outcome — no reply, no nudge, no thread message. The user forwarded a statement and heard
 * nothing back, which is the silent decline the task names. The detection was never the gap;
 * the response was.
 *
 * ── ORDER IS THE DESIGN ──
 * The routes are ranked by (a) likelihood of working and (b) effort asked of the user, in that
 * order. Forwarding alerts is first because it is Spry's native path, needs no new permission
 * and no app switching, and it produces BETTER data than a statement: alerts arrive per
 * transaction, in real time, already carrying merchant and amount. A statement is a monthly
 * lump the user has to go and fetch.
 *
 * That reframing is the point of the copy — this is not an apology with workarounds attached,
 * it is "there is a better way in, here it is".
 */

export type LockedPdfRoute = {
  id: 'forward_alerts' | 'screenshot' | 'unprotected_statement' | 'tell_the_coach'
  /** Imperative, second person, no jargon. */
  title: string
  /** One sentence on why this works. */
  detail: string
  /** True for the route Spry recommends first. */
  recommended?: boolean
}

export const LOCKED_PDF_ROUTES: readonly LockedPdfRoute[] = [
  {
    id: 'forward_alerts',
    title: 'Forward your bank alerts instead',
    detail:
      'Alert emails and SMS are never locked, and they arrive per transaction — so I catch things the day they happen instead of a month later.',
    recommended: true,
  },
  {
    id: 'screenshot',
    title: 'Screenshot the statement in your bank app',
    detail: 'Send me the picture and I will read the rows off it. No password involved.',
  },
  {
    id: 'unprotected_statement',
    title: 'Ask your bank for statements without a password',
    detail:
      'Most Nigerian banks can turn the PDF password off, or send an Excel export instead. One request and every future statement works.',
  },
  {
    id: 'tell_the_coach',
    title: 'Just tell me the ones that matter',
    detail: 'Type or say them here — "rent 70k on the 2nd" is enough. I will do the rest.',
  },
] as const

/**
 * The message Spry sends back. Lands in the coach thread (nudges arrive in the thread, with
 * the bell as catch-up), so it is written as the coach speaking, not as a system error.
 *
 * Deliberate choices in the copy:
 *   - Names the file, so the user knows exactly which message this is about.
 *   - States the refusal as Spry's policy, not as a limitation: "I won't ask you for it"
 *     rather than "I can't open it". The second invites the user to offer the password
 *     anyway; the first closes the door.
 *   - No apology. Nothing went wrong — a locked statement is the bank being sensible.
 */
export function lockedPdfMessage(lockedFiles: readonly string[]): string {
  const names = lockedFiles.filter(Boolean)
  const subject =
    names.length === 0
      ? 'That statement is password-protected'
      : names.length === 1
        ? `${names[0]} is password-protected`
        : `${names.length} of those files are password-protected`

  return [
    `${subject}, so I can't read it — and I won't ask you for the password. Your bank password is yours; nothing should ever ask you to hand it over, including me.`,
    '',
    'There are easier ways in:',
    ...LOCKED_PDF_ROUTES.map((r) => `• ${r.title} — ${r.detail}`),
  ].join('\n')
}

/**
 * The structured form, for a nudge row or a sheet with tappable options rather than a wall of
 * prose. Same content, so the two can never drift.
 *
 * `kind` reuses an existing nudge kind rather than inventing one: this is information the user
 * needs to act on, and adding a seventh kind would mean a new icon, a new Figma variant and a
 * new backend enum for a message that behaves exactly like the others.
 */
export function lockedPdfNudge(lockedFiles: readonly string[]): {
  kind: 'new_subscription' | 'monthly_recap' | 'budget_over'
  title: string
  body: string
  routes: readonly LockedPdfRoute[]
} {
  const names = lockedFiles.filter(Boolean)
  return {
    /* `monthly_recap` is the neutral informational kind — this is not a warning. Rendering a
       locked statement with a warning triangle would tell the user something is wrong when
       nothing is, which is the same wrong-glyph defect recorded for NudgeRow. */
    kind: 'monthly_recap',
    title: names.length === 1 ? `${names[0]} is locked` : 'That statement is locked',
    body: "I won't ask for the password. Here are four ways I can still see those transactions.",
    routes: LOCKED_PDF_ROUTES,
  }
}
