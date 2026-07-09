# Spry — Deploy Runbook (R14)

The backend is **one Next.js app on Vercel** (App Router). There is no separate
"backend service": the `app/api/*` route handlers deploy as Vercel serverless
functions (Fluid Compute), and the crons in `vercel.json` are scheduled by
Vercel. **Supabase** hosts Postgres + Auth + Storage. So:

- **Vercel** = web app + API routes + cron jobs
- **Supabase** = database (project `fkxqkfsfewukknkgkiiy`, migrations 0000–0008 live)

Everything below is the account-gated part of R14 — the code, migrations, and
tests are done and green (419 pass, 1 skip; production `next build` passes).

---

## 1. Environment variables (Vercel → Project → Settings → Environment Variables)

Set these for **Production** (and Preview if you want previews to work). Values
come from Supabase dashboard → Project Settings → API, and Mistral.

| Var | Where it's used | Notes |
|-----|-----------------|-------|
| `NEXT_PUBLIC_SUPABASE_URL` | client + server | Supabase project URL |
| `NEXT_PUBLIC_SUPABASE_ANON_KEY` | client + server (RLS client) | anon/publishable key |
| `SUPABASE_SERVICE_ROLE_KEY` | **cron jobs only** (`lib/supabase/admin.ts`) | **RLS-BYPASS. Server-only. Never `NEXT_PUBLIC_`.** |
| `MISTRAL_API_KEY` | AI extraction/coach | **ROTATE** — the test key was exposed in chat; issue a fresh key. |
| `CRON_SECRET` | cron auth gate (`lib/jobs/http.ts`) | Vercel auto-sends `Authorization: Bearer <CRON_SECRET>` to cron routes. **If unset → cron routes fail closed (401).** A local value is already in `.env.local`; set the SAME value here. |
| `DATABASE_URL` | Drizzle (schema tooling) | not needed at runtime; used for migrations from a dev machine |
| `FX_RATES_URL` | optional | override the FX provider base URL; blank → public default |

**Critical:** `CRON_SECRET` must be set in Vercel for the scheduled jobs to run.
Without it every `/api/cron/*` request (including Vercel's own) gets 401.

## 2. Rotate the Mistral key

The 90-day test key (the one pasted in chat during development — value intentionally
NOT written here) must be treated as compromised. Issue a new key in the Mistral
console, set `MISTRAL_API_KEY` in Vercel, and revoke the old one. Do NOT commit any
key (`.env*` is gitignored except `.env.example`).

## 3. Deploy

```bash
npm i -g vercel          # CLI not installed in this env
vercel link              # link the repo to a Vercel project (first time)
vercel --prod            # deploy to production
```

Or connect the Git repo in the Vercel dashboard for push-to-deploy. The build
command is the default (`next build`); it already passes locally.

## 4. Post-deploy verification

- **Cron auth:** `curl -i https://<domain>/api/cron/nudges` → expect **401**
  (no bearer). Then with the secret:
  `curl -i -H "Authorization: Bearer $CRON_SECRET" https://<domain>/api/cron/nudges`
  → **200 { ok, summary }**. Confirms fail-closed + the gate opens with the secret.
- **Cron schedules:** Vercel dashboard → Project → Cron Jobs shows the 5 jobs
  from `vercel.json` (fx-refresh 06:00, nudges 07:00, debt-reminders 08:00,
  recurring-scan Mon 03:00, monthly-summary 1st 05:00 — all UTC).
- **Auth-gated API:** hit any `/api/insights/*` without a session → **401**.
- **Production Supabase advisor pass:** run `get_advisors` (security) on
  `fkxqkfsfewukknkgkiiy`. Expected: clean of RLS/errors; only the pre-existing
  WARNs remain (`extension_in_public` vector; `rls_auto_enable` SECURITY DEFINER
  bootstrap helper). No new advisories from any migration.

## 5. Known follow-ups (NOT blockers for a first deploy)

- **Paystack webhook** (`app/api/billing/webhook/route.ts`) is an inert stub. Before
  taking real payments: verify `x-paystack-signature` (HMAC-SHA512 over the raw
  body, constant-time), write the plan under the **service role** (a webhook has
  no session), and dedupe on the event reference. The writer (`setPlan`) is ready;
  wiring is deliberately deferred + lawyer sign-off before monetizing.
- **`middleware.ts` → `proxy.ts`** rename (Next 16.2 deprecation warning; cosmetic).
- **Cron scale:** `listUserIds` is unpaginated and each sweep is one 300s pass;
  move to a keyset cursor / queue before large user counts (noted in `lib/jobs/store.ts`).
- **NDPC self-registration** (data protection) is an ops task, not a code gate.
