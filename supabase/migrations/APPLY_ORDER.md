# Live migration apply order (IMPORTANT)

`ALTER TYPE ... ADD VALUE` cannot run inside a transaction. Apply in this exact order:

1. `0000_init.sql`            — apply_migration (transactional)
2. `0001_rls.sql`             — apply_migration
3. **enum values (NON-transactional, via execute_sql, NOT apply_migration):**
   `alter type tx_source add value if not exists 'sms';`
   `alter type tx_source add value if not exists 'whatsapp';`
4. `0002_intelligence_core.sql` — apply_migration (the two ALTER TYPE lines are already
   applied in step 3; the file documents them as a comment, does not re-run them in a txn)
5. `0003_intelligence_rls.sql`  — apply_migration
6. `0004_harden_functions.sql`  — execute_sql or apply_migration
7. `0005_dedup_index.sql`        — apply_migration (R5; NOT yet applied live — partial unique index on (user_id, dedup_hash))

Applied to project fkxqkfsfewukknkgkiiy (Cove MVP) on 2026-07-03. Verified: tx_source =
manual,nl,voice,receipt,sms,whatsapp; 0 tables with RLS disabled; handle_new_user EXECUTE revoked.

7. 0005_dedup_index.sql — apply_migration
8. 0006_match_category_learning.sql — apply_migration, then ALTER FUNCTION ... SET search_path=public (advisor fix)
Applied to fkxqkfsfewukknkgkiiy on 2026-07-06.

9. **plan enum values (NON-transactional, via execute_sql, NOT apply_migration):**
   `alter type plan add value if not exists 'plus';`
   `alter type plan add value if not exists 'pro';`
   `alter type plan add value if not exists 'premium';`
   (Legacy 'free' + 'paid' already exist; 'paid' STAYS as a legacy value — do NOT remove.
   Like tx_source in step 3, these ADD VALUEs cannot run in a txn. Do NOT wrap in
   DO/exception blocks — that swallows the txn error.)
10. 0007_plans_entitlements.sql — apply_migration (the three ALTER TYPE lines above are
    already applied in step 9; the file documents them as a comment, does NOT re-run them
    in a txn). Adds profiles.plan_period + profiles.plan_renews_at, the usage_counters table
    (+ owner-only RLS), and the increment_usage RPC (SECURITY INVOKER, search_path pinned).
R-PRICE authored 2026-07-08 — NOT yet applied live.

9. enum plan values plus/pro/premium — execute_sql (NON-transactional), BEFORE 0007
10. 0007_plans_entitlements.sql (rest: profile cols, usage_counters+RLS, increment_usage RPC) — apply_migration
Applied to fkxqkfsfewukknkgkiiy on 2026-07-08. Advisors clean of R-PRICE issues (increment_usage search_path pinned).

11. 0008_jobs.sql — apply_migration (FULLY TRANSACTIONAL — no ALTER TYPE, so one shot; the
    fx_rates dedup DELETE runs in the same txn before the unique index). Adds detected_subscriptions,
    nudges, monthly_summaries (owner-READ RLS + nudges owner-UPDATE; NO authenticated insert/delete —
    the R13 service-role cron sweeps are the only writers) and the fx_rates (base,quote) unique index.
Applied to fkxqkfsfewukknkgkiiy on 2026-07-08. All 3 new tables RLS-enabled; advisors clean of new
issues (only pre-existing vector-in-public + rls_auto_enable WARNs remain).

12. 0009_harden_rls_auto_enable.sql — apply_migration (R14 hardening; fully transactional). Revokes
    EXECUTE on public.rls_auto_enable() from anon/authenticated/public. SAFE: it's an EVENT TRIGGER
    function (not RPC-callable; fired by DDL machinery, not role EXECUTE), so revoking does NOT affect
    auto-RLS-on-new-tables. Clears the two 0028/0029 SECURITY DEFINER advisor WARNs.
Applied to fkxqkfsfewukknkgkiiy on 2026-07-08. Security advisor now shows a SINGLE WARN
(extension_in_public/vector — benign; moving the extension breaks category_learning's vector column).

13. 0010_debts.sql — apply_migration (R15; fully transactional — CREATE TYPE in DO/exception blocks is
    fine in a txn, unlike ALTER TYPE ADD VALUE). Adds enums debt_direction/debt_status, the debts table
    (owner-only RLS, full CRUD like goals; CHECK constraints principal>0/paid>=0/paid<=principal) and a
    (user_id,status,due_date) index for the reminder sweep.
Applied to fkxqkfsfewukknkgkiiy on 2026-07-08. debts RLS-enabled; advisor unchanged (still the single
benign vector WARN).

14. 0011_referral_attribution.sql — apply_migration (fully transactional; two nullable columns
    + two partial indexes, no ALTER TYPE). Adds profiles.referral_source (text, growth channel
    from ?ref=) and profiles.referred_by (uuid, the referring user). NO new RLS policies needed:
    both live on profiles, which already has RLS + the "own profile" owner policy from 0001.
    NO FK on referred_by — a referral is a historical fact that must survive the referrer
    deleting their account, and a cascade would delete other people's rows. Both columns are
    nullable with NO default, deliberately: attribution is usually unknown, and defaulting to
    'direct' would launder "we don't know" into a fact.
    This is ATTRIBUTION ONLY, not a referral programme — no codes, rewards or fraud rules.
Applied to fkxqkfsfewukknkgkiiy on 2026-08-11 via apply_migration (name: referral_attribution).
Verified: both columns present and nullable, both partial indexes created, profiles RLS still
enabled. Security advisor unchanged - still the single benign extension_in_public/vector WARN.

15. **tx_source enum value (NON-transactional, via execute_sql, NOT apply_migration):**
    `alter type tx_source add value if not exists 'email';`
    (Same constraint as steps 3 and 9 — ALTER TYPE ADD VALUE cannot run in a txn. Do NOT
    wrap in a DO/exception block; that swallows the txn error and leaves the enum silently
    unextended.)
16. 0012_email_capture.sql — apply_migration (the enum line above is already applied in
    step 15; the file documents it as a trailing comment and does NOT re-run it in a txn).
    Adds profiles.inbox_alias (+ unique partial index and a shape CHECK requiring
    `^u-[a-f0-9]{12,}$`) and inbox_alias_rotated_at; the inbox_senders allowlist table
    (owner-only RLS, full CRUD, status pending|trusted|blocked); and on raw_captures:
    status (processed|held_pending_sender|locked|failed), message_id (unique PER USER — the
    webhook idempotency key), from_email, attachment_count, plus a partial index on
    non-processed rows for the "is that you?" review queue.
Applied to fkxqkfsfewukknkgkiiy on 2026-08-11 (step 15 then 16).
Verified: 2 profile cols, 4 raw_captures cols, inbox_senders present with RLS enabled and
1 owner policy, tx_source now ends in 'email'. Also probed the alias CHECK inside a
rolled-back DO block — it correctly refused a weak alias ('u-1'), so the constraint is
effective rather than merely declared. Security advisor unchanged (single benign

17. 0013_chat_threads.sql — apply_migration. FULLY TRANSACTIONAL; no ALTER TYPE ADD VALUE,
    so unlike steps 3/9/15 it needs no separate non-transactional step. It creates two NEW
    enums (`chat_role`, `chat_confirmation_state`) which is transactional — only ADDING a
    value to an existing enum is not.
    Adds: `chat_threads` (title nullable — the coach names it from the first exchange;
    `last_message_at` for the thread list; soft `archived_at`), `chat_messages` (role
    includes 'tool' so a resumed transcript is REPLAYABLE — dropping tool rows would leave
    the model restating numbers it can no longer see, the one thing the system prompt
    forbids; `artifacts` jsonb because rich content is a thread SIBLING, not markup inside
    the text; `source` chat|nudge|capture because nudges land in the thread), and
    `chat_confirmations` — the fail-closed seam for write tools, built BEFORE the first one
    exists so a mutation cannot ship without it. All three: owner-only RLS.
    Two triggers, both in the database rather than in application code because there are
    three writers: `chat_messages_bump` maintains `last_message_at`, and
    `chat_messages_owner` refuses a message whose denormalised `user_id` does not match its
    thread's owner — without it a valid session could insert into someone else's thread,
    since RLS only ever checks the column the caller supplied.
    NOT YET APPLIED — needs a run against fkxqkfsfewukknkgkiiy, then verify: 3 tables with
    RLS enabled and 1 owner policy each, 2 enums present, both triggers present, and probe
    the owner trigger inside a rolled-back block (insert a message with a mismatched
    user_id and confirm it RAISES) so the guard is proven effective rather than declared.

(Historic note for step 16, kept for provenance: Security advisor unchanged, single benign
extension_in_public/vector WARN).
