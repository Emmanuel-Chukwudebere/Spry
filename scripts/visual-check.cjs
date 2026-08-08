/**
 * scripts/visual-check.cjs — local visual + token check for the landing page.
 *
 * Screenshots the dev server at desktop and mobile widths, then asserts that the
 * design-token utilities actually resolved to real values. That check matters
 * because a mistyped Tailwind arbitrary value or an unregistered custom property
 * fails SILENTLY — the class is emitted, the property is empty, and the element
 * just renders unstyled. Reading the computed values back is the only way to
 * know the token layer is wired end to end.
 *
 *     npx next dev --port 3111
 *     node scripts/visual-check.cjs
 *
 * Exits non-zero if any token is unresolved.
 */
const { chromium } = require('playwright-core');
const fs = require('fs');
const os = require('os');
const path = require('path');

const URL = process.env.SHOT_URL || 'http://localhost:3111/';
const DIR = process.env.SHOT_DIR || path.join(os.tmpdir(), 'spry-shots');

(async () => {
  const browser = await chromium.launch({
    channel: 'chrome',
    args: ['--no-sandbox'],
  });
  fs.mkdirSync(DIR, { recursive: true });

  const desk = await browser.newContext({
    viewport: { width: 1440, height: 900 },
    deviceScaleFactor: 1,
  });
  const p1 = await desk.newPage();
  await p1.goto(URL, { waitUntil: 'networkidle', timeout: 60000 });
  await p1.waitForTimeout(1200);
  await p1.screenshot({ path: path.join(DIR, 'desktop-hero.png') });
  await p1.screenshot({
    path: path.join(DIR, 'desktop-full.png'),
    fullPage: true,
  });

  // An unresolved custom property reads back as an empty string.
  const tokens = await p1.evaluate(() => {
    const root = getComputedStyle(document.documentElement);
    const names = [
      '--accent',
      '--text',
      '--bg-elevated',
      '--overlay',
      '--thumb',
      '--elevation-card',
      '--motion-ease-out',
      '--duration-base',
      '--gradient-brand',
    ];
    const out = {};
    for (const n of names) out[n] = root.getPropertyValue(n).trim();
    return out;
  });

  // Does the primary CTA carry a real fill, radius, font and transition?
  const cta = await p1.evaluate(() => {
    const el = document.querySelector('button[type="submit"]');
    if (!el) return null;
    const s = getComputedStyle(el);
    return {
      background: s.backgroundColor,
      color: s.color,
      borderRadius: s.borderRadius,
      fontFamily: s.fontFamily.split(',')[0],
      transitionProperty: s.transitionProperty,
      transitionDuration: s.transitionDuration,
      transitionTimingFunction: s.transitionTimingFunction,
    };
  });

  /**
   * Icon sizing. `iconsax-react` emits width/height ATTRIBUTES from its own
   * `size` default, which a Tailwind `size-*` class then has to override. If the
   * cascade loses, every glyph renders at the wrong size regardless of its class
   * — visible only as icons that look off, never as an error. Reading the boxes
   * back makes that failure loud.
   */
  const icons = await p1.evaluate(() => {
    const out = [];
    for (const svg of document.querySelectorAll('svg')) {
      const r = svg.getBoundingClientRect();
      if (r.width === 0 && r.height === 0) continue;
      out.push({
        w: Math.round(r.width),
        h: Math.round(r.height),
        cls: svg.getAttribute('class') || '',
      });
    }
    const bad = out.filter((i) => i.w < 8 || i.h < 8 || i.w > 80);
    const sizes = {};
    for (const i of out) {
      const k = `${i.w}x${i.h}`;
      sizes[k] = (sizes[k] || 0) + 1;
    }
    return { total: out.length, sizes, suspicious: bad.slice(0, 10) };
  });

  const mob = await browser.newContext({
    viewport: { width: 390, height: 844 },
    deviceScaleFactor: 2,
  });
  const p2 = await mob.newPage();
  await p2.goto(URL, { waitUntil: 'networkidle', timeout: 60000 });
  await p2.waitForTimeout(1200);
  await p2.screenshot({ path: path.join(DIR, 'mobile-hero.png') });

  await browser.close();

  console.log(JSON.stringify({ dir: DIR, tokens, cta, icons }, null, 2));

  const missing = Object.entries(tokens)
    .filter(([, v]) => !v)
    .map(([k]) => k);
  if (missing.length) {
    console.error('UNRESOLVED TOKENS:', missing.join(', '));
    process.exit(1);
  }
})().catch((e) => {
  console.error('FAIL', e.message);
  process.exit(1);
});
