# spry-email-inbound

Cloudflare Email Worker. Receives forwarded bank mail at
`u-<hex>@in.usespry.xyz`, parses the MIME, and POSTs it to
`/api/ingest/email` on the Next app.

Full design rationale: `docs/Email-Capture-and-Onboarding.md`.

---

## Why a Worker and not Resend inbound

Resend was the original plan and would have given us a pre-parsed webhook payload.
It is **not available on the current Resend plan**, and the failure mode is
destructive rather than merely inconvenient:

```
POST /domains {"name":"in.usespry.xyz"}
  → 403 "Your plan includes 1 domain. Upgrade to add more."
```

Enabling receiving on the one allowed domain then demands the MX record on the
**apex** (`name: ""` → `inbound-smtp.us-east-1.amazonaws.com`), which would replace
Cloudflare's three MX records and take `hello@usespry.xyz` down — the sender the
waitlist confirmation uses. Tested against the live account and reverted.

Cloudflare Email Routing is already enabled on the apex, is free, and supports the
per-address rules an alias scheme needs. The cost is parsing MIME ourselves, which
is what `postal-mime` handles.

---

## Deploy

```bash
cd workers/email-inbound
npm install
npx wrangler secret put INBOUND_SECRET   # same value as the app's env var
npx wrangler deploy
```

`INBOUND_SECRET` must match `INBOUND_SECRET` in the Vercel project. The app's route
**fails closed** without it (503), because a missing secret must never mean "allow
everyone" on a write endpoint.

## Bind the routing rule

### There is no wildcard rule. This was wrong in an earlier version of this file.

Email Routing matchers are only `literal` (one exact address) or `all`. Verified
against the live API on 2026-08-12 — the `matchers[].type` enum is exactly
`["all", "literal"]`. So `u-*@in.usespry.xyz`, which earlier revisions of this
README and `wrangler.jsonc` both instructed, **cannot be created.** The two real
options:

| Option | Cost |
|---|---|
| **Zone catch-all → Worker** (chosen) | One rule, no per-signup API call. But it is zone-wide, so apex mail reaches the Worker too. |
| One `literal` rule per user | Caps Spry at 200 users (rules-per-zone limit) and makes signup depend on a Cloudflare token in the app. Rejected. |

Steps:

1. **Enable Email Routing on `in.usespry.xyz`.** The apex is onboarded; the
   subdomain is not, and a subdomain needs its own MX + SPF. `GET
   /zones/:id/email/routing/dns?subdomain=in.usespry.xyz` reports what is missing
   (3 MX + 1 SPF, all on `in.usespry.xyz`; nothing on the apex).
2. **Point the catch-all at the Worker:** Email → Email Routing → Routing rules →
   **Catch-all** → *Send to a Worker* → `spry-email-inbound`.

**Why moving the catch-all is safe for `hello@usespry.xyz`:** it has its own
`literal` rule at priority 0, and the catch-all sits at priority 2147483647. A
literal match always wins, so `hello@` keeps forwarding to the mailbox.

**Why the Worker must drop apex mail silently.** The catch-all being replaced was
`drop`. Once it points here, every typo and spam probe to `usespry.xyz` reaches
this Worker — so `classifyRecipient` returns `drop` for any host that is not
`INBOUND_DOMAIN`, and the handler returns without calling `setReject`. Rejecting
instead would convert a silent drop into a bounce for all of that traffic. Only a
malformed alias *on the inbound subdomain* bounces.

## Local testing

`wrangler dev` exposes an endpoint that triggers the `email()` handler with a raw
message:

```bash
npx wrangler dev

curl -X POST 'http://localhost:8787/cdn-cgi/handler/email' \
  --url-query 'from=ada@example.com' \
  --url-query 'to=u-7f3a9c2e4b1d@in.usespry.xyz' \
  --header 'Content-Type: application/json' \
  --data-raw 'From: "Ada" <ada@example.com>
To: u-7f3a9c2e4b1d@in.usespry.xyz
Subject: Debit Alert: NGN4,200.00
Message-ID: <test-1@example.com>
Content-Type: text/plain

Debit Alert: NGN4,200.00 UBER BV AMSTERDAM NL. Bal: NGN482,050'
```

Point `APP_URL` at a local Next server in `wrangler.jsonc` `vars` to exercise the
whole path.

---

## Behaviour worth knowing

**An unknown alias is REJECTED at SMTP, not dropped.** A rejection bounces, so a
user who mistypes their own alias learns the mail did not arrive. Dropping it would
look like Spry lost their statement. The reject reason is deliberately generic so it
cannot be used to probe which aliases exist.

**Delivery happens in `ctx.waitUntil`.** The SMTP transaction does not wait on the
app: a slow ingest would hold the connection and risk the sending server retrying,
producing duplicate deliveries. The app is idempotent on Message-ID, but not
provoking the retry is better.

**Encrypted PDFs are detected but never opened.** A PDF's `/Encrypt` trailer entry
is readable without the password, so the Worker can tell the app *which* file is
locked. Spry never asks for a statement password — at Nigerian banks it is derived
from date-of-birth or account digits, making it PII and a banking credential.
Encrypted attachments are reported with `contentBase64: null`; there is no reason to
ship the bytes of a document we have decided not to open.

**This Worker holds no database credential.** It cannot resolve an alias to a user
or read anyone's data — all of that lives behind the app route. A compromised Worker
leaks the ability to submit captures, not the ability to read a ledger.
