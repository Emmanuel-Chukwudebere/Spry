/**
 * lib/ingest/email-store.ts — the real Supabase implementation of EmailIngestStore.
 *
 * Kept out of `email.ts` so that file stays free of DB and env concerns and its
 * tests never import the SDK.
 *
 * ── WHY THIS USES THE SERVICE ROLE ───────────────────────────────────────────
 * Inbound email has no session. The request comes from a Cloudflare Worker on
 * behalf of someone who sent an email, so there is no JWT for RLS to scope by, and
 * the anon client would be refused by every owner policy.
 *
 * The safety property is that **every query below is explicitly scoped by a userId
 * that was resolved from the alias**. The alias lookup is the only unscoped query,
 * and it is an exact match on a unique indexed column. No function here accepts a
 * user id from the caller's payload.
 *
 * The same key already backs the R13 cron sweeps (see lib/jobs), so this introduces
 * no new secret and no new trust boundary.
 */

import { createClient, type SupabaseClient } from '@supabase/supabase-js'

import type { EmailIngestStore } from './email'
import { persistIngest, type PersistSupabaseClient } from './persist'
import { getIngestContext, type QuerySupabaseClient } from '@/lib/db/queries'

/**
 * A service-role client. Returns null when the env is missing, so the route can
 * answer 503 instead of throwing at import time — the same shape as
 * `waitlistDepsFromEnv`.
 */
export function serviceClient(): SupabaseClient | null {
  const url = process.env.NEXT_PUBLIC_SUPABASE_URL
  const key = process.env.SUPABASE_SERVICE_ROLE_KEY
  if (!url || !key) {
    const missing = [
      !url && 'NEXT_PUBLIC_SUPABASE_URL',
      !key && 'SUPABASE_SERVICE_ROLE_KEY',
    ].filter(Boolean)
    console.error(`[ingest/email] not configured — missing ${missing.join(', ')}`)
    return null
  }
  return createClient(url, key, {
    auth: { autoRefreshToken: false, persistSession: false },
  })
}

export function makeEmailStore(supabase: SupabaseClient): EmailIngestStore {
  return {
    async findUserByAlias(alias) {
      const { data, error } = await supabase
        .from('profiles')
        .select('id, country')
        .eq('inbox_alias', alias)
        .maybeSingle()

      if (error || !data) return null
      return { userId: data.id as string }
    },

    async getSender(userId, email) {
      const { data, error } = await supabase
        .from('inbox_senders')
        .select('status')
        .eq('user_id', userId)
        .eq('email', email)
        .maybeSingle()

      if (error || !data) return null
      return { status: data.status as 'pending' | 'trusted' | 'blocked' }
    },

    async recordSender(userId, email, status) {
      /**
       * Upsert on (user_id, email) — the table's unique constraint.
       *
       * `message_count` is incremented via an RPC-free read-then-write because the
       * count is an abuse SIGNAL, not a ledger figure: a lost increment under
       * concurrency is acceptable, and a stored procedure for it would be
       * ceremony. What must not happen is the status being overwritten — hence
       * `onConflict` with `ignoreDuplicates: false` but status only ever set to its
       * existing value by the caller.
       */
      const { data: existing } = await supabase
        .from('inbox_senders')
        .select('message_count')
        .eq('user_id', userId)
        .eq('email', email)
        .maybeSingle()

      await supabase.from('inbox_senders').upsert(
        {
          user_id: userId,
          email,
          status,
          message_count: (existing?.message_count ?? 0) + 1,
        },
        { onConflict: 'user_id,email' },
      )
    },

    async hasMessage(userId, messageId) {
      const { data, error } = await supabase
        .from('raw_captures')
        .select('id')
        .eq('user_id', userId)
        .eq('message_id', messageId)
        .limit(1)
        .maybeSingle()

      if (error) return false
      return Boolean(data)
    },

    async insertRawCapture(row) {
      const { data, error } = await supabase
        .from('raw_captures')
        .insert({
          user_id: row.userId,
          channel: row.channel,
          raw_text: row.rawText,
          status: row.status,
          message_id: row.messageId,
          from_email: row.fromEmail,
          attachment_count: row.attachmentCount,
        })
        .select('id')
        .single()

      if (error || !data) {
        throw new Error(`insertRawCapture failed: ${error?.message ?? 'no id'}`)
      }
      return data.id as string
    },

    async persistRun(userId, result, meta) {
      /**
       * `persistIngest` writes the audit row and the transactions together, so it
       * is reused whole. The email-specific columns are then patched onto the row
       * it created — calling `insertRawCapture` as well would leave TWO audit rows
       * for one message, and re-implementing its transaction sequence would
       * duplicate the dedup-conflict handling it already gets right.
       */
      const persisted = await persistIngest(
        supabase as unknown as PersistSupabaseClient,
        userId,
        result,
      )

      const { error } = await supabase
        .from('raw_captures')
        .update({
          status: meta.status,
          message_id: meta.messageId,
          from_email: meta.fromEmail,
          attachment_count: meta.attachmentCount,
        })
        .eq('id', persisted.rawCaptureId)

      /**
       * A failed patch is NOT fatal. The transactions are already saved and the
       * audit row exists; losing the email metadata costs provenance in the UI, not
       * correctness of the ledger. Throwing here would tell the Worker to retry a
       * message that has in fact been captured, which is the worse outcome.
       */
      if (error) {
        console.warn(`[ingest/email] metadata patch failed: ${error.message}`)
      }

      return persisted
    },

    async getContext(userId) {
      return getIngestContext(supabase as unknown as QuerySupabaseClient, userId)
    },
  }
}

/**
 * Generate an inbox alias.
 *
 * 16 hex chars = 64 bits from a CSPRNG. The DB CHECK requires at least 12, and
 * this exceeds it: the alias is a bearer secret reachable by anyone who can send
 * email, so guessing must be infeasible rather than merely unlikely. Every failed
 * guess also hits the Worker's alias-shape check and is rejected at SMTP.
 */
export function generateAlias(): string {
  const bytes = new Uint8Array(8)
  crypto.getRandomValues(bytes)
  const hex = Array.from(bytes)
    .map((b) => b.toString(16).padStart(2, '0'))
    .join('')
  return `u-${hex}`
}
