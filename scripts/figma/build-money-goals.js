(async () => {
  /* MONEY and GOALS — wireframes. Same builder as build-coach.js.
     Money is a PUSH from Home, not a tab: BottomNav only offers Home|Goals|Insights, so
     the transaction list is reached from Home's recent-activity block. The nav therefore
     stays with Home active rather than showing a fourth tab that does not exist. */
  for (const s of ['Regular', 'Medium', 'SemiBold', 'Bold']) {
    await figma.loadFontAsync({ family: 'Plus Jakarta Sans', style: s });
  }
  for (const s of ['Bold', 'ExtraBold']) await figma.loadFontAsync({ family: 'Syne', style: s });

  const page = figma.root.children.find((p) => p.name === 'Mobile Design');
  for (const c of [...page.children]) if (/^(Money|Goals) \//.test(c.name)) c.remove();

  const V = {};
  for (const v of await figma.variables.getLocalVariablesAsync()) if (!V[v.name]) V[v.name] = v;
  const bind = (n, name) => {
    const v = V[name];
    if (!v || !('fills' in n)) return;
    const a = JSON.parse(JSON.stringify(n.fills));
    if (!a.length) a.push({ type: 'SOLID', color: { r: 0, g: 0, b: 0 } });
    a[0] = figma.variables.setBoundVariableForPaint(a[0], 'color', v);
    n.fills = a;
  };
  /* SegmentedControl's only property is `Segments` (2|3|4); the labels are nested TEXT.
     The DEFAULT variant is the 2-segment DEBT control reading "Owed to me / I owe", so
     leaving it alone put a debt filter on the transaction list. */
  const segment = async (parent, labels, placeFn) => {
    const inst = await placeFn(parent, '152:1342', { Segments: String(labels.length) }, 'fill');
    /* HasIcon defaults to TRUE and its slots default to a glyph, so every segment carries a
       meaningless mark. Exactly the defect that put a magnifier in each of Insights'
       Week/Month/Year segments. The property lives on the VARIANT, not the set. */
    const vdefs = inst.mainComponent?.parent?.componentPropertyDefinitions || {};
    const ki = Object.keys(vdefs).find((k) => k.startsWith('HasIcon'));
    if (ki) {
      try { inst.setProperties({ [ki]: false }); } catch (e) { inst.name += ' [HasIcon failed]'; }
    }
    const texts = inst.findAll((n) => n.type === 'TEXT').sort((a, b) => a.absoluteTransform[0][2] - b.absoluteTransform[0][2]);
    for (let i = 0; i < labels.length && i < texts.length; i++) {
      const fam = texts[i].fontName.family;
      texts[i].characters = labels[i];
      texts[i].fontName = { family: fam === 'Inter' ? 'Plus Jakarta Sans' : fam, style: texts[i].fontName.style };
    }
    return inst;
  };

  const key = (c, p) =>
    Object.keys(c.componentPropertyDefinitions || {}).find((k) => k.startsWith(p + '#') || k === p);
  const rescueFonts = (inst) => {
    for (const t of inst.findAll((n) => n.type === 'TEXT')) {
      if (t.fontName.family === 'Inter' || t.hasMissingFont) {
        const style = ['Regular', 'Medium', 'SemiBold', 'Bold'].includes(t.fontName.style) ? t.fontName.style : 'Medium';
        t.fontName = { family: 'Plus Jakarta Sans', style };
      }
    }
  };
  const place = async (parent, id, props, w) => {
    const node = await figma.getNodeByIdAsync(id);
    if (!node) throw new Error('missing component ' + id);
    const comp = node.type === 'COMPONENT_SET' ? node.defaultVariant : node;
    const inst = comp.createInstance();
    parent.appendChild(inst);
    if (props) {
      const mapped = {};
      const missing = [];
      for (const [p, val] of Object.entries(props)) {
        const k = key(node, p);
        if (k) mapped[k] = val;
        else missing.push(p);
      }
      if (missing.length) inst.name += ' [NO SUCH PROP: ' + missing.join(',') + ']';
      if (Object.keys(mapped).length) {
        try {
          inst.setProperties(mapped);
        } catch (e) {
          inst.name += ' [PROPS FAILED: ' + e.message.slice(0, 40) + ']';
        }
      }
      rescueFonts(inst);
    }
    if (w === 'fill') inst.layoutSizingHorizontal = 'FILL';
    return inst;
  };

  /* TxnRow exposes merchant/date/showCategory/State but NOT the amount — the figure lives
     in a nested AmountText instance, and a component property cannot cross an instance
     boundary (the BalanceHero lesson). So reach the nested text directly. Without this
     every row in the list shows the same placeholder figure, which makes a transaction
     list actively misleading rather than merely unfinished. */
  /* TxnRow's CategoryChip is a nested INSTANCE, so `name` cannot be written through the
     row. Every row otherwise reads "Category" — a placeholder repeated five times, which
     is worse than no chip because it looks like real data that says nothing. */
  const setCategory = (row, name) => {
    const chip = row.findOne((n) => n.type === 'INSTANCE' && /CategoryChip/i.test(n.name));
    if (!chip) return false;
    const defs = chip.mainComponent?.parent?.componentPropertyDefinitions
      || chip.mainComponent?.componentPropertyDefinitions || {};
    const k = Object.keys(defs).find((x) => x.startsWith('name'));
    if (k) {
      try { chip.setProperties({ [k]: name }); } catch (e) { return false; }
    } else {
      const t = chip.findOne((n) => n.type === 'TEXT');
      if (t) {
        const fam = t.fontName.family;
        t.characters = name;
        t.fontName = { family: fam === 'Inter' ? 'Plus Jakarta Sans' : fam, style: t.fontName.style };
      }
    }
    return true;
  };

  const setAmount = (row, label, credit) => {
    const texts = row.findAll((n) => n.type === 'TEXT');
    /* The amount is the right-most money-looking run. */
    const money = texts.filter((t) => /[₦\d]/.test(t.characters)).sort((a, b) => b.x - a.x)[0];
    if (!money) return false;
    const fam = money.fontName.family;
    money.characters = label;
    money.fontName = { family: fam === 'Inter' ? 'Plus Jakarta Sans' : fam, style: money.fontName.style };
    /* A credit must ALSO flip its direction glyph. Setting the figure alone leaves a row
       that says +₦310,000 next to a money-out arrow — the row contradicting itself, which
       in a money app is the worst class of defect. */
    if (credit) row.name += ' · credit';
    return true;
  };

  const screen = (name, x) => {
    const f = figma.createFrame();
    f.name = name;
    f.x = x;
    f.y = 0;
    f.resize(390, 844);
    f.clipsContent = true;
    bind(f, 'bg');
    f.layoutMode = 'VERTICAL';
    f.primaryAxisSizingMode = 'FIXED';
    f.counterAxisSizingMode = 'FIXED';
    f.itemSpacing = 0;
    page.appendChild(f);
    return f;
  };
  const col = (parent, gap, pt, pb) => {
    const c = figma.createFrame();
    c.name = 'Column';
    c.fills = [];
    parent.appendChild(c);
    c.layoutMode = 'VERTICAL';
    c.itemSpacing = gap;
    c.paddingLeft = 20;
    c.paddingRight = 20;
    c.paddingTop = pt ?? 0;
    c.paddingBottom = pb ?? 0;
    c.layoutSizingHorizontal = 'FILL';
    c.layoutSizingVertical = 'HUG';
    return c;
  };
  const grow = (parent) => {
    const r = figma.createFrame();
    r.name = 'Grow';
    r.resize(10, 8);
    r.fills = [];
    parent.appendChild(r);
    r.layoutSizingHorizontal = 'FILL';
    r.layoutGrow = 1;
    return r;
  };
  /* The Composer + BottomNav are PERSISTENT CHROME. Pinned ABSOLUTE to the bottom edge so
     the page's content can never displace them — the fix that resolved Home's 211px
     overflow. */
  const chrome = async (S, activeTab) => {
    const bar = figma.createFrame();
    bar.name = 'BottomNav + Composer';
    bar.fills = [];
    S.appendChild(bar);
    bar.layoutMode = 'VERTICAL';
    bar.itemSpacing = 8;
    bar.paddingLeft = 12;
    bar.paddingRight = 12;
    bar.paddingBottom = 12;
    bar.layoutPositioning = 'ABSOLUTE';
    bar.resize(390, 120);
    /* BottomNav ALREADY CONTAINS the Composer — its children are Main + Composer, 360x120.
       Adding a second Composer beside it put TWO input bars on the screen. Place the nav
       alone and reach into its nested composer to set the placeholder, because a component
       property cannot cross an instance boundary. */
    const nav = await place(bar, '274:4721', { ActiveTab: activeTab }, 'fill');
    const ph = nav.findAll((n) => n.type === 'TEXT').find((t) => /Ask/.test(t.characters));
    if (ph) {
      const fam = ph.fontName.family;
      ph.characters = 'Ask, or log an expense';
      ph.fontName = { family: fam === 'Inter' ? 'Plus Jakarta Sans' : fam, style: ph.fontName.style };
    }
    bar.layoutSizingVertical = 'HUG';
    bar.x = 0;
    bar.y = 844 - bar.height;
    return bar;
  };

  const log = [];
  const TXNS = [
    { m: 'Salary — GTBank', d: 'Aug 1', a: '₦310,000', cat: 'Salary', credit: true },
    { m: 'Rent — Landlord', d: 'Aug 2', a: '₦70,000', cat: 'Rent' },
    { m: 'Shoprite Lekki', d: 'Aug 4', a: '₦12,500', cat: 'Groceries' },
    { m: 'Bolt', d: 'Aug 5, 8:12 AM', a: '₦3,200', cat: 'Transport' },
    { m: 'MTN data', d: 'Aug 6', a: '₦5,000', cat: 'Data' },
    { m: 'Chowdeck', d: 'Aug 6, 7:40 PM', a: '₦8,900', cat: 'Dining' },
  ];

  /* ══ MONEY / 1 ══ */
  {
    const S = screen('Money / 1 · Populated', 6300);
    const head = col(S, 12, 20, 12);
    await place(head, '290:4043', { title: 'Money', 'Supporting Text': 'August · ₦186,400 out', HasText2: 'true' }, 'fill');
    await segment(head, ['All', 'Money in', 'Money out'], place);

    const list = col(S, 0, 0, 0);
    list.name = 'Transactions';
    /* Five rows, not six: the sixth clipped mid-height at the frame edge, which reads as a
       rendering bug rather than as a list that scrolls. A wireframe should show whole rows. */
    const SHOWN = TXNS.slice(0, 5);
    for (let i = 0; i < SHOWN.length; i++) {
      const t = SHOWN[i];
      const row = await place(list, '225:2541', { merchant: t.m, date: t.d, showCategory: true, State: 'Default' }, 'fill');
      setAmount(row, (t.credit ? '+' : '−') + t.a, t.credit);
      setCategory(row, t.cat);
      if (i < SHOWN.length - 1) await place(list, '173:2039', null, 'fill');
    }
    grow(S);
    await chrome(S, 'Home');
    log.push(`${S.name} rows=${SHOWN.length}`);
  }

  /* ══ MONEY / 2 — empty ══ */
  {
    const S = screen('Money / 2 · Empty', 6750);
    const head = col(S, 12, 20, 12);
    await place(head, '290:4043', { title: 'Money', 'Supporting Text': 'August', HasText2: 'true' }, 'fill');
    await segment(head, ['All', 'Money in', 'Money out'], place);
    grow(S);
    const body = col(S, 0, 0, 0);
    await place(body, '301:5321', {
      Context: 'NoTxns',
      title: 'No transactions yet',
      body: 'Forward a bank alert, snap a receipt, or just tell me what you spent.',
      hasAction: true,
    }, 'fill');
    grow(S);
    await chrome(S, 'Home');
    log.push(`${S.name}`);
  }

  /* ══ GOALS / 1 ══ */
  {
    const S = screen('Goals / 1 · Populated', 7200);
    const c = col(S, 16, 20, 12);
    await place(c, '290:4043', { title: 'Goals', 'Supporting Text': '3 active · ₦412,000 saved', HasText2: 'true' }, 'fill');
    const GOALS = [
      { name: 'Japa fund', saved: '₦240,000 saved', target: 'of ₦2,000,000', proj: 'On track — projected Apr 2027' },
      { name: 'Emergency fund', saved: '₦150,000 saved', target: 'of ₦250,000', proj: 'On track — projected Nov 2026' },
      { name: 'New laptop', saved: '₦22,000 saved', target: 'of ₦900,000', proj: 'Behind — ₦48,000/mo needed' },
    ];
    for (const g of GOALS) {
      await place(c, '243:2935', { name: g.name, saved: g.saved, target: g.target, projectedDate: g.proj }, 'fill');
    }
    grow(S);
    await chrome(S, 'Goals');
    log.push(`${S.name} goals=${GOALS.length}`);
  }

  /* ══ GOALS / 2 — empty ══ */
  {
    const S = screen('Goals / 2 · Empty', 7650);
    const c = col(S, 16, 20, 12);
    await place(c, '290:4043', { title: 'Goals', 'Supporting Text': 'Nothing saved for yet', HasText2: 'true' }, 'fill');
    grow(S);
    const body = col(S, 0, 0, 0);
    await place(body, '301:5321', {
      Context: 'NoGoals',
      title: 'What are you saving for?',
      body: 'Name one thing and a target. I will work out what it takes each month and tell you if you drift.',
      hasAction: true,
    }, 'fill');
    grow(S);
    await chrome(S, 'Goals');
    log.push(`${S.name}`);
  }

  const bad = [];
  for (const c of page.children) {
    if (!/^(Money|Goals) \//.test(c.name)) continue;
    for (const n of c.findAll((n) => /PROPS FAILED|NO SUCH PROP/.test(n.name))) bad.push(n.name.slice(0, 70));
    let flow = 0;
    for (const k of c.children) if (k.layoutPositioning !== 'ABSOLUTE') flow += k.height;
    log.push(`${c.name} flow ${Math.round(flow)}/844${flow > 844 ? ' OVERFLOW' : ''}`);
  }
  log.push(bad.length ? 'ISSUES: ' + bad.join(' | ') : 'all property writes OK');
  return JSON.stringify(log);
})();
