/**
 * lib/auth/actions.ts — the sign-in / sign-up / sign-out server actions.
 *
 * PLUMBING ONLY. These are the callable behaviours; the screens that call them are
 * not designed yet. Each returns a plain, serialisable result so whatever UI lands
 * later can render its own states without this file knowing anything about them.
 *
 * Two methods, both chosen deliberately:
 *   • Google OAuth — one tap, no password to forget or leak.
 *   • Email + password WITH VERIFICATION REQUIRED.
 *
 * ── WHY VERIFICATION IS NOT OPTIONAL HERE ────────────────────────────────────
 * Beyond the usual reasons, Spry has a specific one: the verified email address is
 * seeded as a TRUSTED forwarding sender for inbound capture (see
 * docs/Email-Capture-and-Onboarding.md §1.3). If someone could sign up with an
 * address they do not control, they would be handed a trusted channel into a
 * ledger keyed to that address. Verification is what makes the allowlist mean
 * anything.
 *
 * Supabase enforces this server-side when "Confirm email" is enabled in the
 * dashboard — that setting is the actual control, and it MUST be on. The code
 * below is written to behave correctly either way rather than assuming it: on
 * signup it reports `needsVerification` from the response shape instead of
 * declaring the user signed in.
 *
 * ── ERRORS ───────────────────────────────────────────────────────────────────
 * Provider messages are never returned to the client. Supabase's auth errors
 * distinguish "wrong password" from "no such user", which is a user-enumeration
 * oracle — an attacker can discover who has a Spry account. Every failure is
 * mapped to one generic code, and the detail goes to the server log.
 */
'use server'

import { redirect } from 'next/navigation'

import { createClient } from '@/lib/supabase/server'

/** Generic outcome. Never carries provider text. */
export type AuthResult =
  | { ok: true; needsVerification?: boolean }
  | { ok: false; error: AuthErrorCode }

export type AuthErrorCode =
  | 'invalid_credentials'
  | 'invalid_email'
  | 'weak_password'
  | 'rate_limited'
  | 'unavailable'

/** Mirrors the client-side rule in the waitlist form. */
const EMAIL_RE = /^[^\s@]+@[^\s@]+\.[^\s@]{2,}$/
const MAX_EMAIL_LEN = 254

/**
 * 10 characters, not 8.
 *
 * Supabase's default minimum is 6, which is too low for the one credential
 * guarding someone's financial history. Length beats composition rules — mandating
 * symbols pushes people toward `Password1!` patterns that are easier to guess than
 * a long ordinary phrase — so this checks length only and leaves character choice
 * alone. Configure the same minimum in the Supabase dashboard so it is enforced
 * server-side too, not just here.
 */
const MIN_PASSWORD = 10

function normalizeEmail(value: string): string {
  return value.trim().toLowerCase()
}

/** Where Supabase sends the user after they click a confirmation link. */
function callbackUrl(next?: string): string {
  // `www` is the canonical host — the apex answers 308 → www. An emailed
  // confirmation link that redirects mid-flight is the kind of thing that works in
  // testing and fails for one mail client.
  const base =
    process.env.NEXT_PUBLIC_APP_URL ??
    (process.env.NODE_ENV === 'production'
      ? 'https://www.usespry.xyz'
      : 'http://localhost:3000')
  const url = new URL('/auth/callback', base)
  // Only a relative path is ever forwarded; the callback validates it again.
  if (next && next.startsWith('/') && !next.startsWith('//')) {
    url.searchParams.set('next', next)
  }
  return url.toString()
}

/**
 * Map a provider error to one generic code, and log the real one.
 *
 * `invalid_credentials` is returned for BOTH a wrong password and an unknown
 * address, on purpose — see the header note on enumeration.
 */
function classify(message: string, status?: number): AuthErrorCode {
  const m = message.toLowerCase()
  if (status === 429 || m.includes('rate limit') || m.includes('too many')) {
    return 'rate_limited'
  }
  if (m.includes('password') && (m.includes('short') || m.includes('weak') || m.includes('least'))) {
    return 'weak_password'
  }
  if (m.includes('invalid') && m.includes('email')) return 'invalid_email'
  if (m.includes('credentials') || m.includes('not found') || m.includes('invalid login')) {
    return 'invalid_credentials'
  }
  return 'unavailable'
}

// ---------------------------------------------------------------------------
// Email + password
// ---------------------------------------------------------------------------

export async function signUpWithPassword(
  email: string,
  password: string,
  next?: string,
): Promise<AuthResult> {
  const address = normalizeEmail(email)

  if (address.length > MAX_EMAIL_LEN || !EMAIL_RE.test(address)) {
    return { ok: false, error: 'invalid_email' }
  }
  if (password.length < MIN_PASSWORD) {
    return { ok: false, error: 'weak_password' }
  }

  const supabase = await createClient()
  const { data, error } = await supabase.auth.signUp({
    email: address,
    password,
    options: { emailRedirectTo: callbackUrl(next) },
  })

  if (error) {
    console.warn('[auth] signUp failed:', error.message)
    return { ok: false, error: classify(error.message, error.status) }
  }

  /**
   * Read verification state from the RESPONSE rather than assuming the dashboard
   * setting. With "Confirm email" on, Supabase returns a user with no session and
   * `email_confirmed_at` unset. Deriving it this way means the flow stays correct
   * if the setting is ever changed.
   *
   * Note: Supabase deliberately returns a success-shaped response for an address
   * that already exists (again, to avoid enumeration). So "check your email" is
   * the honest thing to show here either way — we genuinely do not know, and
   * should not.
   */
  const needsVerification = !data.session

  return { ok: true, needsVerification }
}

export async function signInWithPassword(
  email: string,
  password: string,
): Promise<AuthResult> {
  const address = normalizeEmail(email)

  // Validate shape but do NOT distinguish it in the error — a different response
  // for a malformed address still leaks which strings are real accounts.
  if (!EMAIL_RE.test(address) || password.length === 0) {
    return { ok: false, error: 'invalid_credentials' }
  }

  const supabase = await createClient()
  const { error } = await supabase.auth.signInWithPassword({
    email: address,
    password,
  })

  if (error) {
    console.warn('[auth] signIn failed:', error.message)
    return { ok: false, error: classify(error.message, error.status) }
  }

  return { ok: true }
}

/** Re-send the confirmation mail. Rate-limited by Supabase. */
export async function resendVerification(email: string, next?: string): Promise<AuthResult> {
  const address = normalizeEmail(email)
  if (!EMAIL_RE.test(address)) return { ok: false, error: 'invalid_email' }

  const supabase = await createClient()
  const { error } = await supabase.auth.resend({
    type: 'signup',
    email: address,
    options: { emailRedirectTo: callbackUrl(next) },
  })

  if (error) {
    console.warn('[auth] resend failed:', error.message)
    return { ok: false, error: classify(error.message, error.status) }
  }
  return { ok: true }
}

// ---------------------------------------------------------------------------
// Forgotten / changed password
// ---------------------------------------------------------------------------

/**
 * Step 1 of recovery: mail a reset link.
 *
 * ALWAYS reports success, even for an address with no account. The alternative
 * tells an attacker which addresses are registered — the same enumeration oracle
 * the sign-in errors avoid, and a worse one here because it needs no password
 * guess at all. The UI must therefore say "if that address has an account, the
 * link is on its way" rather than "check your email", which would be a claim we
 * cannot make.
 *
 * A genuinely malformed address is the one case that returns an error, since that
 * is a typo the user needs to see and reveals nothing.
 */
export async function requestPasswordReset(email: string): Promise<AuthResult> {
  const address = normalizeEmail(email)
  if (address.length > MAX_EMAIL_LEN || !EMAIL_RE.test(address)) {
    return { ok: false, error: 'invalid_email' }
  }

  const supabase = await createClient()
  const { error } = await supabase.auth.resetPasswordForEmail(address, {
    // Recovery links land on the same callback, which exchanges the code for a
    // short-lived session and then sends the user to the new-password screen.
    redirectTo: callbackUrl('/new-password'),
  })

  if (error) {
    // Log it, but still answer ok — except for a rate limit, which the user needs
    // to know about or they will keep tapping a button that does nothing.
    console.warn('[auth] reset request failed:', error.message)
    const code = classify(error.message, error.status)
    if (code === 'rate_limited') return { ok: false, error: 'rate_limited' }
  }

  return { ok: true }
}

/**
 * Step 2 of recovery: set the new password.
 *
 * Requires the recovery session the callback just established — Supabase treats
 * the emailed code as proof of address ownership, so no current password is asked
 * for here (the user does not have one they remember; that is why they are here).
 *
 * The session check is not a formality. Without it, `updateUser` on an
 * unauthenticated client fails in a way that is easy to mistake for a validation
 * error, and the user is told their password is wrong when the real problem is an
 * expired link.
 */
export async function setNewPassword(password: string): Promise<AuthResult> {
  if (password.length < MIN_PASSWORD) {
    return { ok: false, error: 'weak_password' }
  }

  const supabase = await createClient()
  const {
    data: { user },
  } = await supabase.auth.getUser()

  if (!user) {
    // Expired or already-used recovery link.
    return { ok: false, error: 'invalid_credentials' }
  }

  const { error } = await supabase.auth.updateUser({ password })
  if (error) {
    console.warn('[auth] password update failed:', error.message)
    return { ok: false, error: classify(error.message, error.status) }
  }

  return { ok: true }
}

/**
 * Change password while signed in — re-verifying the CURRENT one first.
 *
 * Supabase's `updateUser` does not require the old password, which means a
 * borrowed or unlocked phone is enough to take over the account permanently. So
 * this re-authenticates explicitly before changing anything. That extra sign-in
 * call is the whole point of the function existing rather than callers using
 * `updateUser` directly.
 */
export async function changePassword(
  currentPassword: string,
  newPassword: string,
): Promise<AuthResult> {
  if (newPassword.length < MIN_PASSWORD) {
    return { ok: false, error: 'weak_password' }
  }

  const supabase = await createClient()
  const {
    data: { user },
  } = await supabase.auth.getUser()

  if (!user?.email) {
    return { ok: false, error: 'invalid_credentials' }
  }

  // Re-auth. A wrong current password stops here.
  const { error: reauthError } = await supabase.auth.signInWithPassword({
    email: user.email,
    password: currentPassword,
  })
  if (reauthError) {
    return { ok: false, error: 'invalid_credentials' }
  }

  const { error } = await supabase.auth.updateUser({ password: newPassword })
  if (error) {
    console.warn('[auth] password change failed:', error.message)
    return { ok: false, error: classify(error.message, error.status) }
  }

  return { ok: true }
}

// ---------------------------------------------------------------------------
// Google
// ---------------------------------------------------------------------------

/**
 * Starts the Google flow by REDIRECTING to the provider.
 *
 * `signInWithOAuth` on the server returns a URL rather than performing the
 * redirect, so this throws Next's `redirect()` — which means it never returns and
 * has no result type. Callers must not expect one.
 *
 * The provider must be enabled in the Supabase dashboard with
 * `<project>.supabase.co/auth/v1/callback` registered as the authorised redirect
 * URI on the Google side.
 */
export async function signInWithGoogle(next?: string): Promise<never> {
  const supabase = await createClient()

  const { data, error } = await supabase.auth.signInWithOAuth({
    provider: 'google',
    options: {
      redirectTo: callbackUrl(next),
      /**
       * `consent` + offline so Google returns a refresh token on re-auth rather
       * than only on the very first grant. Without it, a user who revokes and
       * returns can end up with a session that cannot be refreshed.
       */
      queryParams: { access_type: 'offline', prompt: 'consent' },
    },
  })

  if (error || !data?.url) {
    console.warn('[auth] google start failed:', error?.message)
    redirect('/sign-in?error=provider')
  }

  redirect(data.url)
}

// ---------------------------------------------------------------------------
// Sign out
// ---------------------------------------------------------------------------

export async function signOut(): Promise<never> {
  const supabase = await createClient()
  // `local` scope: sign out THIS device only. A global sign-out would kill the
  // user's other sessions, which is a security action, not a UI action — it
  // belongs behind an explicit "sign out everywhere" control.
  await supabase.auth.signOut({ scope: 'local' })
  redirect('/')
}
