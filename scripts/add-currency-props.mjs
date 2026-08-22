/**
 * scripts/add-currency-props.mjs — thread `currency` + `locale` through the two remaining
 * money composites that could only ever render naira.
 *
 * `MoneyFigure` now takes an ISO code (defaulting to NGN, so nothing existing changes).
 * `BudgetBar` and `GoalCard` render amounts through it but had no way to say which currency,
 * so a GBP ledger displayed as naira — the component silently mislabelling the money it was
 * given. Same fix in both files, applied by script because it is the same four edits twice and
 * a hand edit would drift between them.
 *
 * Idempotent: exits non-zero if a file has already been changed.
 */
import { readFileSync, writeFileSync } from 'node:fs'

const CURRENCY_PROPS = `  /**
   * ISO 4217 code and BCP 47 locale for the amounts. Default to the home market, so every
   * existing caller is unchanged.
   *
   * These exist because the amounts render through \`MoneyFigure\`, which formats them — a
   * component that formats money and cannot be told which currency it is does not fail, it
   * mislabels. A GBP ledger drawn with a ₦ is worse than one drawn with no symbol at all.
   */
  currency?: string
  locale?: string
`

const files = [
  {
    path: 'components/money/budget-bar.tsx',
    propsAnchor: '  state?: BudgetState\n  className?: string\n}',
    propsReplace: `  state?: BudgetState\n${CURRENCY_PROPS}  className?: string\n}`,
    edits: [
      {
        from: '          <MoneyFigure kobo={spentKobo} className="text-text" /> /{" "}\n          <MoneyFigure kobo={limitKobo} />',
        to: '          <MoneyFigure\n            kobo={spentKobo}\n            currency={currency}\n            locale={locale}\n            className="text-text"\n          />{" "}\n          /{" "}\n          <MoneyFigure kobo={limitKobo} currency={currency} locale={locale} />',
      },
      {
        from: 'aria-label={`${category} budget: ${formatKobo(spentKobo)} of ${formatKobo(limitKobo)}, ${badge.label}`}',
        to: 'aria-label={`${category} budget: ${formatKobo(spentKobo, currency, locale)} of ${formatKobo(limitKobo, currency, locale)}, ${badge.label}`}',
      },
    ],
    destructure: { from: '  state = "under",', to: '  state = "under",\n  currency = "NGN",\n  locale = "en-NG",' },
  },
  {
    path: 'components/money/goal-card.tsx',
    propsAnchor: "  /** e.g. \"On track — projected Dec 2026\". */\n  projectedDate?: string\n  className?: string\n}",
    propsReplace: `  /** e.g. "On track — projected Dec 2026". */\n  projectedDate?: string\n${CURRENCY_PROPS}  className?: string\n}`,
    edits: [
      {
        from: 'aria-label={`${name}: ${formatKobo(savedKobo)} of ${formatKobo(targetKobo)}`}',
        to: 'aria-label={`${name}: ${formatKobo(savedKobo, currency, locale)} of ${formatKobo(targetKobo, currency, locale)}`}',
      },
      {
        from: '          <MoneyFigure kobo={savedKobo} />',
        to: '          <MoneyFigure kobo={savedKobo} currency={currency} locale={locale} />',
      },
      {
        from: '          <MoneyFigure kobo={targetKobo} />',
        to: '          <MoneyFigure kobo={targetKobo} currency={currency} locale={locale} />',
      },
    ],
    destructure: { from: '  projectedDate,', to: '  projectedDate,\n  currency = "NGN",\n  locale = "en-NG",' },
  },
]

let failed = false
for (const file of files) {
  let src = readFileSync(file.path, 'utf8')
  if (src.includes('currency?: string')) {
    console.error(`${file.path}: already has a currency prop — skipping`)
    failed = true
    continue
  }

  const apply = (from, to, label) => {
    if (!src.includes(from)) {
      console.error(`${file.path}: could not find ${label}`)
      failed = true
      return
    }
    src = src.replace(from, to)
  }

  apply(file.propsAnchor, file.propsReplace, 'props block')
  apply(file.destructure.from, file.destructure.to, 'destructure')
  file.edits.forEach((e, i) => apply(e.from, e.to, `edit ${i + 1}`))

  writeFileSync(file.path, src, 'utf8')
  console.log(`${file.path}: currency + locale threaded`)
}

process.exit(failed ? 1 : 0)
