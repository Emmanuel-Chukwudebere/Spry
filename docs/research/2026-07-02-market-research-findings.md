# Market Research Findings — Nigeria AI Money Coach
## Deep-research pass, adversarially verified · 2 July 2026

**Method:** 105 agents across 5 angles → 23 sources fetched → 108 claims extracted → 25 verified by
3-vote adversarial verification (2/3 refutes kills a claim) → 18 confirmed, 7 refuted. Citations inline.
**Read this alongside** the PRD and strategy map. ⚠️ = contradicts or pressures a prior assumption.

---

## Executive summary

A lean WhatsApp/AI "money coach" for Nigerian professionals and freelancers is **viable but harder than
assumed on two fronts**: (1) **willingness-to-pay is severely income-constrained** — much lower than our
$3–4/mo working assumption; (2) the **regulatory green light is an absence of prohibition, not an
endorsement**. Competitors are real but leave gaps: Xara competes on *moving money* (transactional, not a
coach); KeepAm owns the *tax* wedge; POQT isn't localized for Nigeria; TallyPadi is a shop POS, not a
personal-finance coach. The capture wedge (bank alerts) is confirmed for the majors we checked.

---

## 1. Competitor teardown

**Xara (usexara.ai) — strongest direct competitor. [high confidence]**
WhatsApp-native AI financial assistant for Nigeria (Naira, Pidgin, personas like "Mama Ngozi"). But it
**executes real transactions** — transfers to 50+ banks, bill payments, airtime/data, recurring transfers —
i.e. competes on *moving money*, not advice. Crucially, it **launched without its own CBN license by sitting
on licensed partners** (wallets via Rubies MFB, airtime via Kuda, 9PSB). NDPC-certified.
→ *Two takeaways:* (a) the partner-license precedent proves a lean entry is possible; (b) top rivals compete
on transactions, so an advice-only coach is a *lighter* offering than what's winning attention.
⚠️ Reported traction (~45,000 users, ~₦8B processed) was internally inconsistent and **did NOT survive
verification** — treat all competitor adoption numbers skeptically. Sources: usexara.ai, Techpoint.

**KeepAm (keepam.ng) — owns the tax wedge. [high confidence]**
"Nigeria's leading tax compliance platform," tagline *"Know What You Owe. Keep What's Yours,"* targeting the
exact segment (freelancers, content creators, remote workers, SMEs). Built directly on NTA 2025 (correct
bands + rent relief encoded).
⚠️ **Important correction to our earlier assumption:** the claims that KeepAm *lacks* WhatsApp/SMS parsing
and savings, and that its only AI is receipt-scanning, were **REFUTED** (didn't survive verification). So we
**cannot assume clean differentiation gaps** on KeepAm — must verify its actual feature set directly before
positioning against it. KeepAm publishes **no public Naira price** (conversion undisclosed). Source: keepam.ng.

**POQT (poqt.cloud) — overlapping capture tech, NOT localized. [high confidence]**
WhatsApp-native, no install; logs via text, 5-sec voice, receipt/PDF upload with auto-categorization —
i.e. our exact capture UX exists. BUT USD-only pricing ($4/mo; $3.17/mo semi-annual; **$2.42/mo annual**),
English/Spanish/Portuguese, global/LatAm audience, **no Nigeria SMS parsing, tax, or FX tools**. Source: poqt.cloud.

**TallyPadi (tallypadi.com) — NOT a competitor. [high confidence]**
WhatsApp POS/bookkeeping for shop owners (sales, receipts, inventory, debtors). Useful only as a **price
benchmark: ~₦3,000–5,000/month** for a WhatsApp SME tool. Source: tallypadi.com.

**Payd — alternative monetization model. [supporting]**
Fintech paying African freelancers monetizes by **percentage, not subscription**: 1.5% transaction fee,
1% FX margin, 4% yield on liquidity. Relevant to the WTP problem below. Source: TechCabal 2025-12.

---

## 2. Willingness-to-pay ⚠️ (the biggest flag)

**Income severely constrains pricing. [confirmed]** PiggyVest 2025 (26,000+ respondents): **28% report no
income, 30% earn below ₦100,000/month** (≈3 in 5 under ₦100k or nothing); **only 5% earn above ₦1m/month.**

**Conversion is brutal. [from source extraction]** In survival-first markets, freemium free-to-paid
conversion runs **~0.5–1.5%** (consumer apps 0.2–0.8%) — **5–10× lower than Western markets**; a
**₦1,000/month price is already a meaningful barrier**.

**Benchmarks:** POQT $2.42–4/mo; TallyPadi ₦3,000–5,000/mo. FX pain is real — some platforms charge **up to
10%** to receive foreign currency; PayPal is restricted for receiving in Nigeria.

⚠️ **Implication for us:** our PRD's "$3–4/mo floor for 70–80% margin" assumption collides with a market where
₦1,000 (~$0.65) is a barrier and conversion is <1.5%. With COGS at $0.50–1/user/mo, **pure subscription may
not clear**. Strongly suggests either (a) a **percentage/FX-margin model** (like Payd) layered on the
high-value FX use case, (b) a much lower price with volume, or (c) monetizing the acute-pain moments
(tax filing, proof-of-income) as one-off paid events rather than a monthly SaaS fee.
*Caveat:* "what actually converts" was only half-answered — these are list prices + income data, not proven
elasticity. Real conversion testing needed.

---

## 3. Nigeria Tax Act 2025 (freelancers) [high confidence]

Effective **1 January 2026**. Progressive bands on chargeable income (after deductions):

| Band | Rate |
|---|---|
| First ₦800,000 | 0% |
| Next ₦2,200,000 | 15% |
| Next ₦9,000,000 | 18% |
| Next ₦13,000,000 | 21% |
| Next ₦25,000,000 | 23% |
| Above ₦50,000,000 | 25% |

- **Rent relief:** 20% of annual rent, **capped ₦500,000** (NTA 2025 §30(2)(a)(vi)), an allowable deduction.
- The ₦800,000 is a **0% band on chargeable income after reliefs**, not a flat exemption.
- **Filing deadline 31 March** (on prior-year income); **filing required even if exempt** to verify eligibility.
- **Penalties:** late filing **₦50,000 + ₦25,000/month**; late payment **10% of tax + 21%/yr interest**.
Sources: PwC Worldwide Tax Summaries (rev. 29 May 2026), Omaplex, BusinessDay, TaxNGR, KeepAm.
*Gap:* exact TaxPro Max filing workflow was not fully verified.

---

## 4. Savings-partner integration ⚠️ (unanswered — a hole in the plan)

**The core question — do PiggyVest / Cowrywise offer APIs, affiliate/referral programs, or usable deep-links
a non-fund-holding third party could integrate without a license — was NOT answered by any verified claim.**
Our "auto-save via referral/deep-link" WTP lever rests on this unverified assumption. Must be validated
directly (partner BD conversations / docs).
- **Mono** offers programmatic financial data (Connect real-time data, no-code Statement Pages, Data
  Enrichment) as a *data* path — but whether a third party uses it without its own compliance agreements is a
  separate licensing question. The "Mono is licensed, 100+ banks, 5M accounts" claim was **REFUTED**. Source: mono.co.

---

## 5. Bank-alert coverage [partial]

- **First Bank FirstAlert:** automatically available (default/opt-out) to all customers; fires on **every
  debit and credit as it occurs.** [confirmed] Source: firstbanknigeria.com.
- **UBA:** SMS + email alerts covering deposits/withdrawals/all transactions — but on **enrolled** accounts
  (opt-in, not confirmed default). [confirmed] Source: ubagroup.com.
- **SMS alerts are billed, not free:** GTB raised its per-SMS fee to **₦6 (from ₦4)** effective 1 May 2025;
  customers can opt out. [confirmed] Source: Premium Times.
⚠️ **UX/cost implication:** because SMS alerts cost the *user* money per message and can be opted out, a
"forward every bank SMS" flow has friction/cost. Email alerts (often free) and the RN notification-listener
may be better default channels than paid SMS.
*Gap:* alert defaults/formats for **GTB, Access, Zenith, Opay, Kuda, PalmPay, Moniepoint** were NOT verified —
still needed for the parser's format library.

---

## 6. Regulatory read ⚠️ (a gap, NOT a green light — the load-bearing flag)

An app that **only parses user-forwarded bank SMS/receipts and gives advice (deep-linking to licensed apps)**
sits in a **regulatory gap**: Nigeria's open-banking implementation guidelines (run by the non-profit Open
Banking Nigeria, and explicitly "not legally binding") govern **API data flows between regulated entities** —
they neither authorize nor prohibit SMS parsing. **No verified source affirmatively states this model is legal
without a CBN license or open-banking sponsor.** The conclusion rests on *absence of prohibition*, and the
binding CBN framework is **actively evolving** (open banking officially launched August 2025).
Supporting: full payment/wallet/custody licenses are very capital-intensive (CBN Switching & MMO licenses
each need **₦2bn capital + ₦2bn escrow**) — reinforcing "never hold funds." The Xara precedent shows even
*transactional* apps launch on **partner licenses** rather than their own.
→ **Action:** get a Nigerian fintech lawyer to confirm the parse-and-advise, deep-link-only model before
monetizing. Do not treat "not prohibited" as "cleared."

---

## Open questions (unresolved — need direct validation)
1. TaxPro Max exact filing workflow, deadlines detail, penalty enforcement.
2. **PiggyVest/Cowrywise API/affiliate/deep-link reality** (blocks the auto-save lever).
3. Alert defaults + formats for GTB, Access, Zenith, Opay, Kuda, PalmPay, Moniepoint.
4. **What price actually converts** in Nigeria for tax/FX/leak-detection/savings (real elasticity, not list prices).

## Refuted claims (did NOT survive verification — do not rely on these)
- KeepAm uses a Free/Pro/Business freemium model with no public Naira price → refuted (0-3).
- KeepAm's only AI is receipt-scanning and it lacks WhatsApp/SMS/savings → refuted (0-3). **We cannot assume these gaps.**
- First Bank email alerts are free while SMS is ₦4 → refuted (0-3) as stated.
- UBA alerts require in-branch enrollment → refuted (1-2).
- Open banking is the mandatory route for bank-data access → refuted (1-2).
- Mono is a licensed aggregator with 100+ banks / 5M accounts → refuted (0-3).
- Xara: 45,000 users / ₦8B processed → refuted (1-2), internally inconsistent.

## Source-quality caveats
Competitor findings lean on vendors' own live sites (authoritative for positioning/pricing/features, not for
adoption/quality). PiggyVest income data is self-reported and may skew to the financially engaged. The
regulatory read is the highest-stakes flag — it is a gap, not an endorsement.
