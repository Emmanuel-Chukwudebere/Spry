(async () => {
  /* HOME — the calm anchor. Structure locked from the user's 9 references; the dark
     variant was the strongest and settled the open question: the balance dominates by
     ISOLATION, not size.  See TASTE.md → "Home".

       greeting/insight → balance (+ neutral month) → goals strip → history → composer

     THE DONUT MOVED TO INSIGHTS (user, 2026-08-13). It is analysis, and analysis
     belongs on the analysis screen — it was also the one element that made Home read
     as a dashboard, which the Never list forbids.

     What remains is what Design-Brief §6.2 asks Home to answer:
       balance        the ONE number for "am I okay?"
       neutral month  in vs out — and BalanceHero already carries this INSIDE it
                      (IncomeCol / ExpenseCol), so no separate StatCards. Two stat
                      cards restating what the hero already says is duplication, and
                      duplication is what makes a screen feel like a dashboard.
       goals strip    without it, "am I GROWING?" has no answer on the anchor screen
       history        the last few real records — the user's own ask

     THE HEADLINE IS THE INSIGHT, in the coach's voice, with INLINE DATA CHIPS. It is
     deliberately larger than the balance: the headline answers "am I growing?", the
     number answers "how much?" — wealth-forward before ledger-forward.

     ONE VOICE: this headline is literally the same content as the thread's most recent
     coach message. Tapping into the Coach continues a conversation rather than
     starting one.

     Two frames: populated and empty.

     ── MOTION SPEC (Figma cannot hold it; contract for `ship`) ──
     Values from app/globals.css. Nothing invented.

     1. HEADLINE ARRIVING (first paint / after a new insight)
        The sentence sets, then the two data chips scale 0.94→1 with opacity, 200ms
        --duration-base ease-out, staggered 60ms. Only the CHIPS move: the prose is
        the frame, the figures are the news. Never animate a partial figure — hold
        each chip until its full value is available.

     2. BALANCE COUNT-UP
        Only on the session's first view, 600ms, ease-out, tabular figures so no
        digit shifts width mid-count. On every later return it is simply THERE —
        a number that re-counts on every visit is decoration, and this is the one
        value users come to check.

     3. GOALS + HISTORY SETTLING
        opacity + translateY(6px→0), 200ms ease-out, staggered 80ms. A short stagger
        reads as the page settling; an even one reads as a list being dealt out.

     4. PULL TO REFRESH
        Rubber-band resistance past the boundary, then a spring back:
        {type:'spring', bounce:0.2, duration:0.5}. Velocity handed off from the
        gesture, per apple-design §5 — the animation continues at the finger's speed
        rather than restarting from zero.

     5. GOALS STRIP SCROLL
        Momentum projection, decelerationRate 0.998 (apple-design §6), snapping to
        the projected endpoint — not to the nearest card from the release point.

     6. TAB CHANGE
        The BottomNav's travelling pill, 200ms, NO overshoot — tab switching is not a
        momentum gesture (already shipped and measured).

     Reduced motion: chips and rows fade without translate; the balance appears at its
     final value with no count-up. */
  for (const s of ['Regular', 'Medium', 'SemiBold', 'Bold']) {
    await figma.loadFontAsync({ family: 'Plus Jakarta Sans', style: s });
  }
  for (const s of ['SemiBold', 'Bold', 'ExtraBold']) {
    await figma.loadFontAsync({ family: 'Syne', style: s });
  }

  const page = figma.root.children.find((p) => p.name === 'Mobile Design');
  for (const c of [...page.children]) if (/^Home \//.test(c.name)) c.remove();

  /* Every id below was read live from the Style Guide, not remembered — an earlier
     pass carried a wrong GoalCard id from memory. */
  const HERO = await figma.getNodeByIdAsync('227:2642');
  const GOAL = await figma.getNodeByIdAsync('243:2935');
  const TXNROW = await figma.getNodeByIdAsync('225:2541');
  const NUDGE = await figma.getNodeByIdAsync('292:4254');
  const NAV = await figma.getNodeByIdAsync('274:4721');
  const AVATAR = await figma.getNodeByIdAsync('200:2388');
  const BUTTON = await figma.getNodeByIdAsync('135:828');

  const V = {};
  for (const v of await figma.variables.getLocalVariablesAsync()) if (!V[v.name]) V[v.name] = v;
  const bind = (n, name, isStroke) => {
    const v = V[name];
    if (!v) return;
    const k = isStroke ? 'strokes' : 'fills';
    if (!(k in n)) return;
    const a = JSON.parse(JSON.stringify(n[k]));
    if (!a.length) a.push({ type: 'SOLID', color: { r: 0, g: 0, b: 0 } });
    a[0] = figma.variables.setBoundVariableForPaint(a[0], 'color', v);
    n[k] = a;
  };
  const key = (set, p) =>
    Object.keys(set.componentPropertyDefinitions || {}).find((k) => k.startsWith(p));
  const icon = async (parent, id, size, colorVar) => {
    const comp = await figma.getNodeByIdAsync(id);
    const inst = comp.createInstance();
    inst.resize(size, size);
    /* INSTANCE_SWAP and createInstance both bring the glyph's RAW paints, not tokens —
       so every icon has to be re-bound by hand or the gate flags it. */
    for (const n of [inst, ...inst.findAll(() => true)]) {
      if (!('fills' in n) || !Array.isArray(n.fills) || !n.fills.length) continue;
      if (n.fills[0].type !== 'SOLID') continue;
      const f = JSON.parse(JSON.stringify(n.fills));
      f[0] = figma.variables.setBoundVariableForPaint(f[0], 'color', V[colorVar]);
      n.fills = f;
    }
    parent.appendChild(inst);
    return inst;
  };
  const sp = (parent, h, name) => {
    const r = figma.createFrame();
    r.name = name || 'space-' + h;
    r.resize(10, h);
    r.fills = [];
    parent.appendChild(r);
    r.layoutSizingHorizontal = 'FILL';
    return r;
  };
  const txt = (parent, chars, size, fam, style, col, lh, ls) => {
    const n = figma.createText();
    n.fontName = { family: fam, style };
    n.characters = chars;
    n.fontSize = size;
    n.lineHeight = { value: lh, unit: 'PIXELS' };
    if (ls) n.letterSpacing = { value: ls, unit: 'PERCENT' };
    bind(n, col);
    parent.appendChild(n);
    n.layoutSizingHorizontal = 'FILL';
    n.textAutoResize = 'HEIGHT';
    return n;
  };

  /* Repair every text node inside an instance whose TEXT property we just set.
     Setting a TEXT property through the API replaces the run and it comes back on
     Inter with AUTO leading — the component's own font binding does not survive.
     Has to run LAST for that instance, since any further property write resets it. */
  const refont = (inst, size, style, lh) => {
    for (const t of inst.findAll((n) => n.type === 'TEXT')) {
      if (t.fontName.family === 'Inter') {
        t.fontName = { family: 'Plus Jakarta Sans', style: style || 'Regular' };
      }
      if (t.lineHeight.unit === 'AUTO') t.lineHeight = { value: lh || 20, unit: 'PIXELS' };
    }
  };

  /* The Composer + BottomNav is PERSISTENT CHROME, not a stack item: content
     scrolls under it. In the flow it was pushed off-canvas by 211px of content,
     which is a modelling error rather than a spacing one — a pinned bar cannot be
     displaced by the page. Pinned to the bottom, full width, with the screen's
     bottom padding set to its height so the last row is reachable instead of
     permanently hidden beneath the glass. */
  const pinChrome = (S, nav) => {
    nav.layoutPositioning = 'ABSOLUTE';
    nav.layoutSizingHorizontal = 'FIXED';
    nav.resize(390, nav.height);
    nav.x = 0;
    nav.y = S.height - nav.height;
    nav.constraints = { horizontal: 'STRETCH', vertical: 'MAX' };
    S.paddingBottom = Math.round(nav.height);
    return nav;
  };

  /* An inline data chip: a pill carrying a figure inside a sentence. This is the
     signature — figures live INSIDE prose, not in a stat grid. */
  const chipInline = (parent, text, tone) => {
    const c = figma.createFrame();
    c.name = 'DataChip / ' + text;
    c.layoutMode = 'HORIZONTAL';
    c.paddingLeft = 12;
    c.paddingRight = 12;
    c.paddingTop = 4;
    c.paddingBottom = 4;
    c.cornerRadius = 999;
    c.counterAxisAlignItems = 'CENTER';
    bind(c, tone === 'accent' ? 'accent' : 'surface-2');
    parent.appendChild(c);
    c.layoutSizingHorizontal = 'HUG';
    c.layoutSizingVertical = 'HUG';
    const t = figma.createText();
    t.fontName = { family: 'Syne', style: 'ExtraBold' };
    t.characters = text;
    t.fontSize = 26;
    t.lineHeight = { value: 32, unit: 'PIXELS' };
    t.letterSpacing = { value: -2, unit: 'PERCENT' };
    /* on-accent on accent is 4.503:1 — passes AA by 0.003, so accent labels must be
       UI-weight type. At 26px ExtraBold this is comfortably in that territory. */
    bind(t, tone === 'accent' ? 'on-accent' : 'text');
    c.appendChild(t);
    return c;
  };
  /* A run of headline prose, sized to sit beside the chips. */
  const headWord = (parent, text) => {
    const t = figma.createText();
    t.fontName = { family: 'Syne', style: 'ExtraBold' };
    t.characters = text;
    t.fontSize = 26;
    t.lineHeight = { value: 32, unit: 'PIXELS' };
    t.letterSpacing = { value: -2, unit: 'PERCENT' };
    bind(t, 'text');
    parent.appendChild(t);
    return t;
  };
  /* A section label. UPPER + tracked, so it reads as a quiet signpost rather than
     competing with the headline for voice. */
  const sectionLabel = (parent, label) => {
    const row = figma.createFrame();
    row.name = 'SectionHead / ' + label;
    row.layoutMode = 'HORIZONTAL';
    row.primaryAxisAlignItems = 'SPACE_BETWEEN';
    row.counterAxisAlignItems = 'CENTER';
    row.fills = [];
    parent.appendChild(row);
    row.layoutSizingHorizontal = 'FILL';
    row.layoutSizingVertical = 'HUG';
    const t = txt(row, label, 12, 'Plus Jakarta Sans', 'SemiBold', 'text-faint', 16, 6);
    t.textCase = 'UPPER';
    t.layoutSizingHorizontal = 'FILL';
    return row;
  };

  const screen = async (name, x) => {
    const S = figma.createFrame();
    S.name = name;
    S.resize(390, 844);
    S.layoutMode = 'VERTICAL';
    S.primaryAxisSizingMode = 'FIXED';
    S.counterAxisSizingMode = 'FIXED';
    S.paddingLeft = 20;
    S.paddingRight = 20;
    S.paddingTop = 20;
    S.paddingBottom = 0;
    S.itemSpacing = 0;
    S.clipsContent = true;
    bind(S, 'bg');
    page.appendChild(S);
    S.x = x;
    S.y = 0;

    /* Top row: avatar left, bell right. The bell is the CATCH-UP list — nudges
       themselves arrive as coach messages in the thread, per the locked interaction
       model, so the bell is where you re-read what you missed, not where nudges live. */
    const top = figma.createFrame();
    top.name = 'TopRow';
    top.layoutMode = 'HORIZONTAL';
    top.counterAxisAlignItems = 'CENTER';
    top.primaryAxisAlignItems = 'SPACE_BETWEEN';
    top.fills = [];
    S.appendChild(top);
    top.layoutSizingHorizontal = 'FILL';
    top.layoutSizingVertical = 'HUG';

    const avV =
      AVATAR.children.find((c) => /Type=Initials/.test(c.name) && /Size=Medium/.test(c.name)) ||
      AVATAR.defaultVariant;
    const av = avV.createInstance();
    av.name = 'Avatar';
    top.appendChild(av);
    const kInit = key(AVATAR, 'initials');
    if (kInit) {
      try {
        av.setProperties({ [kInit]: 'A' });
        refont(av, 14, 'SemiBold', 20);
      } catch (e) {}
    }

    const bell = figma.createFrame();
    bell.name = 'BellButton';
    bell.layoutMode = 'HORIZONTAL';
    bell.primaryAxisAlignItems = 'CENTER';
    bell.counterAxisAlignItems = 'CENTER';
    bell.cornerRadius = 999;
    /* FIXED on both axes. An earlier pass left this HUG and auto-layout collapsed
       the disc to the glyph's own 20px — so the 44px tap target existed in the
       code and not on the canvas. */
    bell.primaryAxisSizingMode = 'FIXED';
    bell.counterAxisSizingMode = 'FIXED';
    bell.resize(44, 44);
    /* 44×44 is the tap target; the visible disc is the whole thing, so there is no
       invisible-padding trick to explain to anyone later. */
    bind(bell, 'surface-2');
    top.appendChild(bell);
    await icon(bell, '38:30068', 20, 'text'); /* twotone/notification — a real bell */

    /* The unread dot. accent, not danger: an unread nudge is news, not an alarm —
       and a red dot on the anchor screen is exactly the anxiety the brief forbids.
       ABSOLUTE inside the bell, so auto-layout does not push the glyph off-centre;
       coordinates are relative to the bell, not the screen. */
    const dot = figma.createEllipse();
    dot.name = 'UnreadDot';
    dot.resize(8, 8);
    bind(dot, 'accent');
    bell.appendChild(dot);
    dot.layoutPositioning = 'ABSOLUTE';
    dot.x = 27;
    dot.y = 9;
    return S;
  };

  /* ══════════════ 1 · Home, populated ══════════════ */
  const A = await screen('Home / 1 · Populated', 3600);
  sp(A, 22);

  /* THE HEADLINE. Wrapped rows so prose and chips share a baseline — Figma has no
     inline-flow text, so the line is a WRAP row of prose runs and chips. */
  const head = figma.createFrame();
  head.name = 'Headline / the insight';
  head.layoutMode = 'HORIZONTAL';
  head.layoutWrap = 'WRAP';
  head.itemSpacing = 8;
  head.counterAxisSpacing = 6;
  head.counterAxisAlignItems = 'CENTER';
  head.fills = [];
  A.appendChild(head);
  head.layoutSizingHorizontal = 'FILL';
  head.layoutSizingVertical = 'HUG';
  headWord(head, 'You kept');
  chipInline(head, '₦42,300', 'accent');
  headWord(head, 'this week —');
  chipInline(head, '12% more', 'neutral');
  headWord(head, 'than last.');

  sp(A, 22);

  /* BALANCE — the one number for "am I okay?", plus the neutral month it already
     carries. Dominates by ISOLATION: air above and below, nothing competing. */
  const hero = HERO.createInstance();
  hero.name = 'BalanceHero';
  A.appendChild(hero);
  try {
    hero.setProperties({ [key(HERO, 'balance')]: '₦482,050' });
  } catch (e) {}
  /* income / expense CANNOT be set through the hero: both text layers sit inside
     a nested AmountText instance, and a component property does not cross an
     instance boundary. setProperties returns SUCCESS and changes nothing — which
     is why every screen using the hero was silently showing the component's own
     +₦450,000 / −₦210,500. Reach the nested instances directly. */
  for (const [col, amt] of [['IncomeCol', '310,000'], ['ExpenseCol', '186,400']]) {
    const c = hero.findOne((n) => n.name === col);
    const a = c && c.findOne((n) => n.type === 'INSTANCE' && n.name === 'AmountText');
    if (!a) continue;
    const d = a.mainComponent.parent.componentPropertyDefinitions;
    const k = (x) => Object.keys(d).find((y) => y.startsWith(x));
    try {
      a.setProperties({ [k('amount')]: amt, [k('currency')]: '₦', [k('showSign')]: true });
    } catch (e) {}
    refont(a, 15, 'SemiBold', 20);
  }
  hero.layoutSizingHorizontal = 'FILL';
  refont(hero, 13, 'Regular', 18);

  sp(A, 20);

  /* GOALS STRIP — the grow-wealth artefact, and the only answer on this screen to
     "am I growing?". Horizontal so more than one fits without stacking cards. */
  sectionLabel(A, 'Working toward');
  sp(A, 10);
  const goals = figma.createFrame();
  goals.name = 'GoalsStrip';
  goals.layoutMode = 'HORIZONTAL';
  goals.itemSpacing = 12;
  goals.fills = [];
  /* Clipped, not hugged: the second card runs off the right edge on purpose. A card
     cut by the frame edge is what tells you the row scrolls — a row that ends
     tidily inside the margin looks complete, and nobody swipes a complete row. */
  goals.clipsContent = true;
  A.appendChild(goals);
  goals.layoutSizingHorizontal = 'FILL';
  goals.layoutSizingVertical = 'HUG';
  for (const [name, saved, target, when, pct] of [
    ['MacBook Air', '₦312,000', 'of ₦450,000', 'On track for Dec 14', 312 / 450],
    ['Emergency fund', '₦88,000', 'of ₦300,000', 'On track for Apr 2', 88 / 300],
  ]) {
    const gc = GOAL.createInstance();
    gc.name = 'GoalCard / ' + name;
    goals.appendChild(gc);
    try {
      gc.setProperties({
        [key(GOAL, 'name')]: name,
        [key(GOAL, 'saved')]: saved,
        [key(GOAL, 'target')]: target,
        [key(GOAL, 'projectedDate')]: when,
      });
    } catch (e) {}
    /* FIXED, not FILL: two 240px cards in a 350px row is what produces the cut. */
    gc.layoutSizingHorizontal = 'FIXED';
    gc.resize(240, gc.height);
    /* ProgressFill is a FIXED 150px in the component, so every goal rendered 60%
       full regardless of its numbers. A bar that always reads the same fraction
       asserts a false fact, which is worse than showing no bar at all. */
    const track = gc.findOne((n) => n.name === 'ProgressTrack');
    const pf = gc.findOne((n) => n.name === 'ProgressFill');
    if (track && pf) {
      track.layoutSizingHorizontal = 'FILL';
      pf.resize(Math.max(6, Math.round(track.width * pct)), pf.height);
    }
    refont(gc, 13, 'Regular', 18);
  }

  sp(A, 20);

  /* HISTORY — real records, the user's own ask. Three rows: enough to prove capture
     is working, few enough that Home stays an anchor rather than a ledger. */
  const histHead = sectionLabel(A, 'Today');
  const seeAll = txt(histHead, 'See all', 13, 'Plus Jakarta Sans', 'SemiBold', 'accent', 18);
  seeAll.layoutSizingHorizontal = 'HUG';
  seeAll.textAlignHorizontal = 'RIGHT';

  sp(A, 4);
  const hist = figma.createFrame();
  hist.name = 'History';
  hist.layoutMode = 'VERTICAL';
  hist.itemSpacing = 0;
  hist.fills = [];
  A.appendChild(hist);
  hist.layoutSizingHorizontal = 'FILL';
  hist.layoutSizingVertical = 'HUG';
  const rowV = TXNROW.children.find((c) => c.name === 'State=Default');
  /* TWO rows, not three. At three the content overflowed 844px and pushed the
     BottomNav off-canvas — and Home is an anchor, not a ledger. "See all" is the
     route to the full list. */
  const rows = [
    ['Uber', 'Today, 2:30 PM'],
    ['Salary — GTBank', 'Today, 8:00 AM'],
  ];
  const rowInsts = [];
  for (const [m, d] of rows) {
    const r = rowV.createInstance();
    r.name = 'TxnRow / ' + m;
    hist.appendChild(r);
    try {
      r.setProperties({
        [key(TXNROW, 'merchant')]: m,
        [key(TXNROW, 'date')]: d,
        [key(TXNROW, 'showCategory')]: true,
      });
    } catch (e) {}
    r.layoutSizingHorizontal = 'FILL';
    refont(r, 13, 'Regular', 18);
    rowInsts.push(r);
  }

  /* The nested AmountText and CategoryChip keep their OWN defaults ("25,000",
     "Category") — properties on a nested instance are not reachable from the outer
     one. Three rows all reading ₦25,000 for "Category" is the single most obvious
     tell that a screen is a mock, so each is set directly. */
  /* Per-row glyphs, resolved from the SAME table the app uses
     (lib/categories/icons.ts), so a category maps to one shape in both places.
     Every row previously wore the same category badge AND the same source glyph,
     which put a constant shape in the row's most scannable position and taught
     the eye to skip it. Two dynamic dimensions per row:
       category  Transport -> car,   Salary -> money-recive
       source    sms (a forwarded bank alert) vs receipt (a photo) — the answer to
                 "where did this come from?", which is what makes a ledger
                 trustworthy. Something typed by hand must not look identical to
                 something Spry read for you. */
  const nested = [
    ['4,200', '₦', true, 'Transport', '38:31575', '38:27630'],
    ['310,000', '₦', true, 'Salary', '38:24526', '38:24453'],
  ];
  for (let i = 0; i < rowInsts.length; i++) {
    const [amt, cur, showSign, cat, catIcon, srcIcon] = nested[i];
    const amount = rowInsts[i].findOne((n) => n.type === 'INSTANCE' && n.name === 'AmountText');
    if (amount) {
      const defs = amount.mainComponent.parent.componentPropertyDefinitions;
      const k = (p) => Object.keys(defs).find((x) => x.startsWith(p));
      try {
        amount.setProperties({
          [k('amount')]: amt,
          [k('currency')]: cur,
          [k('showSign')]: showSign,
          [k('showIcon')]: showSign,
        });
      } catch (e) {}
      refont(amount, 15, 'SemiBold', 20);
    }
    const chip = rowInsts[i].findOne((n) => n.type === 'INSTANCE' && n.name === 'CategoryChip');
    if (chip) {
      const defs = chip.mainComponent.parent.componentPropertyDefinitions;
      const k = (p) => Object.keys(defs).find((x) => x.startsWith(p));
      try {
        chip.setProperties({ [k('name')]: cat, [k('icon')]: catIcon });
      } catch (e) {}
      refont(chip, 12, 'Medium', 16);
      /* An INSTANCE_SWAP brings the NEW glyph's raw paints, so the badge has to be
         re-bound after every swap or it reverts to a hardcoded colour. */
      for (const g of chip.findAll((n) => /vuesax/.test(n.name))) {
        for (const n of [g, ...g.findAll(() => true)]) {
          if (!('fills' in n) || !Array.isArray(n.fills) || !n.fills.length) continue;
          if (n.fills[0].type !== 'SOLID') continue;
          const f = JSON.parse(JSON.stringify(n.fills));
          f[0] = figma.variables.setBoundVariableForPaint(f[0], 'color', V['on-accent']);
          n.fills = f;
        }
      }
    }

    /* The SOURCE glyph — the row's other dynamic icon. TxnRow ships it as
       message-text for every row; swap it for the channel this record actually
       arrived through. */
    const srcSlot = rowInsts[i].findOne(
      (n) => n.type === 'INSTANCE' && n.name.indexOf('message-text') !== -1,
    );
    if (srcSlot) {
      const g = await figma.getNodeByIdAsync(srcIcon);
      if (g) {
        try {
          srcSlot.swapComponent(g);
        } catch (e) {}
        for (const n of [srcSlot, ...srcSlot.findAll(() => true)]) {
          if (!('fills' in n) || !Array.isArray(n.fills) || !n.fills.length) continue;
          if (n.fills[0].type !== 'SOLID') continue;
          const f = JSON.parse(JSON.stringify(n.fills));
          f[0] = figma.variables.setBoundVariableForPaint(f[0], 'color', V['text-faint']);
          n.fills = f;
        }
      }
    }
  }

  /* NO NudgeRow here. TASTE.md's one-voice rule — locked by the user — says the
     headline IS the thread's most recent coach message. A NudgeRow carrying a
     DIFFERENT coach line on the same screen means the coach says two unrelated
     things at once, which is precisely the "dashboard with a chatbot bolted on"
     that the rule exists to prevent. Nudges arrive in the thread; the bell is the
     catch-up route for anything older. */


  /* Composer + nav ship as ONE unit — BottomNav includes the composer row, which is
     the bridge into chat. Not a FAB: the capture entry IS the conversation. */
  const navV = NAV.children.find((c) => /ActiveTab=Home/.test(c.name));
  const nav = navV.createInstance();
  nav.name = 'BottomNav + Composer';
  A.appendChild(nav);
  pinChrome(A, nav);

  /* ══════════════ 2 · Home, empty ══════════════ */
  const B = await screen('Home / 2 · Empty', 4050);
  sp(B, 22);

  const head2 = figma.createFrame();
  head2.name = 'Headline / empty';
  head2.layoutMode = 'HORIZONTAL';
  head2.layoutWrap = 'WRAP';
  head2.itemSpacing = 8;
  head2.counterAxisSpacing = 6;
  head2.counterAxisAlignItems = 'CENTER';
  head2.fills = [];
  B.appendChild(head2);
  head2.layoutSizingHorizontal = 'FILL';
  head2.layoutSizingVertical = 'HUG';
  headWord(head2, 'Hey Ada — send me');
  chipInline(head2, 'anything money', 'accent');
  headWord(head2, 'and I’ll sort it.');

  sp(B, 30);

  /* A quiet zero line rather than an empty chart. It states the fact without
     pretending there is something to look at, and the same balance slot the
     populated screen uses stays in the same place — so nothing jumps when the
     first transaction lands. */
  const zeroRow = figma.createFrame();
  zeroRow.name = 'ZeroState';
  zeroRow.layoutMode = 'VERTICAL';
  zeroRow.itemSpacing = 2;
  zeroRow.counterAxisAlignItems = 'MIN';
  zeroRow.fills = [];
  B.appendChild(zeroRow);
  zeroRow.layoutSizingHorizontal = 'FILL';
  zeroRow.layoutSizingVertical = 'HUG';
  const zLabel = txt(zeroRow, 'Total position', 12, 'Plus Jakarta Sans', 'SemiBold', 'text-faint', 16, 6);
  zLabel.textCase = 'UPPER';
  const zero = figma.createText();
  zero.fontName = { family: 'Syne', style: 'ExtraBold' };
  zero.characters = '₦0';
  zero.fontSize = 40;
  zero.lineHeight = { value: 46, unit: 'PIXELS' };
  zero.letterSpacing = { value: -3, unit: 'PERCENT' };
  bind(zero, 'text');
  zeroRow.appendChild(zero);
  zero.textAutoResize = 'HEIGHT';
  zero.layoutSizingHorizontal = 'FILL';
  txt(zeroRow, 'nothing tracked yet', 14, 'Plus Jakarta Sans', 'Regular', 'text-muted', 20);

  sp(B, 28);

  /* ONE guiding card — warm, not a sad blank, and pointing at the single highest-value
     first action rather than listing every channel at equal weight. */
  const guide = figma.createFrame();
  guide.name = 'GuideCard';
  guide.layoutMode = 'VERTICAL';
  guide.itemSpacing = 10;
  guide.paddingLeft = 18;
  guide.paddingRight = 18;
  guide.paddingTop = 18;
  guide.paddingBottom = 18;
  guide.cornerRadius = 20;
  bind(guide, 'surface-2');
  B.appendChild(guide);
  guide.layoutSizingHorizontal = 'FILL';
  guide.layoutSizingVertical = 'HUG';
  const gi = figma.createFrame();
  gi.name = 'IconDisc';
  gi.resize(40, 40);
  gi.layoutMode = 'HORIZONTAL';
  gi.primaryAxisAlignItems = 'CENTER';
  gi.counterAxisAlignItems = 'CENTER';
  gi.cornerRadius = 999;
  bind(gi, 'accent');
  guide.appendChild(gi);
  await icon(gi, '38:32367', 20, 'on-accent'); /* send-2 — forwarding */
  txt(guide, 'Forward your first bank alert', 17, 'Syne', 'Bold', 'text', 24, -2);
  txt(
    guide,
    'Any debit or credit SMS. I’ll read it, sort it, and your position starts filling in.',
    14,
    'Plus Jakarta Sans',
    'Regular',
    'text-muted',
    20,
  );

  sp(B, 12);
  const alts = figma.createFrame();
  alts.name = 'AltChannels';
  alts.layoutMode = 'HORIZONTAL';
  alts.itemSpacing = 10;
  alts.fills = [];
  B.appendChild(alts);
  alts.layoutSizingHorizontal = 'FILL';
  alts.layoutSizingVertical = 'HUG';
  /* Ghost, not Primary — there is already one primary action on this screen, and two
     equal-weight CTAs is the same as none. */
  const ghost = BUTTON.children.find(
    (c) =>
      /Style=Ghost/.test(c.name) && /Size=Medium/.test(c.name) && /State=Default/.test(c.name),
  );
  for (const [label, ic] of [
    ['Snap a receipt', '38:25532'],
    ['Just say it', '38:25650'],
  ]) {
    const b = ghost.createInstance();
    b.name = 'CTA / ' + label;
    alts.appendChild(b);
    try {
      b.setProperties({
        [key(BUTTON, 'label')]: label,
        [key(BUTTON, 'hasLeadingIcon')]: true,
        [key(BUTTON, 'leadingIcon')]: ic,
      });
    } catch (e) {}
    b.layoutSizingHorizontal = 'FILL';
    refont(b, 15, 'SemiBold', 20);
  }

  const nav2 = navV.createInstance();
  nav2.name = 'BottomNav + Composer';
  B.appendChild(nav2);
  pinChrome(B, nav2);

  return JSON.stringify({
    populated: A.id,
    empty: B.id,
    instances: [A, B].map((s) => s.findAll((n) => n.type === 'INSTANCE').length),
  });
})();
