(async () => {
  /* THE HEADLINE DID NOT FIT, and the arithmetic says why.

     Budget above the pinned chrome:
       844 − 20 (top padding) − 120 (Composer+Nav) = 704px of content

     Everything else, measured live:
       TopRow 44 · space 22 · space 18 · BalanceHero 120 · space 20
       goals block 152 (label 16 + space 10 + cards 126) · space 20
       history block 238 (label 18 + space 4 + two TxnRows 216)
       = 634

     Which leaves exactly 70px for the headline. At 26px with TWO data chips it
     wrapped to FIVE lines and took 200px — the chips are separate boxes, so a
     chip plus its neighbouring prose run exceeded 350px and every item landed on
     its own line. That is what pushed 148px of content past the viewport.

     Fix, in order of what to sacrifice:
       · 26px → 22px. Still by far the largest type on the screen, so the headline
         still leads the hierarchy; the reference's look was the WEIGHT and the
         tight tracking, not the exact size.
       · ONE chip, not two. The figure is the news and earns the pill; the
         comparison stays as prose. Two pills in one sentence also competed —
         with both boxed, neither read as the point.

     Result: 2 lines, 34 + 6 + 28 = 68px, inside the 70px budget with room to
     spare and nothing clipped. */
  for (const s of ['SemiBold', 'Bold', 'ExtraBold']) {
    await figma.loadFontAsync({ family: 'Syne', style: s });
  }

  const V = {};
  for (const v of await figma.variables.getLocalVariablesAsync()) if (!V[v.name]) V[v.name] = v;
  const bind = (n, name) => {
    const v = V[name];
    if (!v) return;
    const a = JSON.parse(JSON.stringify(n.fills));
    if (!a.length) a.push({ type: 'SOLID', color: { r: 0, g: 0, b: 0 } });
    a[0] = figma.variables.setBoundVariableForPaint(a[0], 'color', v);
    n.fills = a;
  };

  const SIZE = 22;
  const LH = 28;

  const build = (head, parts) => {
    for (const c of [...head.children]) c.remove();
    head.itemSpacing = 8;
    head.counterAxisSpacing = 6;
    for (const [kind, text] of parts) {
      if (kind === 'chip') {
        const c = figma.createFrame();
        c.name = 'DataChip / ' + text;
        c.layoutMode = 'HORIZONTAL';
        c.paddingLeft = 11;
        c.paddingRight = 11;
        c.paddingTop = 3;
        c.paddingBottom = 3;
        c.cornerRadius = 999;
        c.counterAxisAlignItems = 'CENTER';
        bind(c, 'accent');
        head.appendChild(c);
        c.layoutSizingHorizontal = 'HUG';
        c.layoutSizingVertical = 'HUG';
        const t = figma.createText();
        t.fontName = { family: 'Syne', style: 'ExtraBold' };
        t.characters = text;
        t.fontSize = SIZE;
        t.lineHeight = { value: LH, unit: 'PIXELS' };
        t.letterSpacing = { value: -2, unit: 'PERCENT' };
        /* on-accent on accent measures 4.503:1 — it clears AA by 0.003, so a label
           on accent must be UI-weight type. 22px ExtraBold is well inside that. */
        bind(t, 'on-accent');
        c.appendChild(t);
      } else {
        const t = figma.createText();
        t.fontName = { family: 'Syne', style: 'ExtraBold' };
        t.characters = text;
        t.fontSize = SIZE;
        t.lineHeight = { value: LH, unit: 'PIXELS' };
        t.letterSpacing = { value: -2, unit: 'PERCENT' };
        bind(t, 'text');
        head.appendChild(t);
      }
    }
  };

  const log = [];

  /* The populated frame had GROWN to 997px: an auto-layout frame with FIXED
     primaryAxisSizingMode still expands when its children exceed it, so the
     overflow showed up as a taller artboard rather than clipped content. Restore
     844 AFTER the headline shrinks, or it simply grows again. */
  const A = await figma.getNodeByIdAsync('445:11338');
  const headA = A.children.find((c) => /^Headline/.test(c.name));
  build(headA, [
    ['word', 'You kept'],
    ['chip', '₦42,300'],
    ['word', 'this week, 12% up.'],
  ]);

  const B = await figma.getNodeByIdAsync('445:11606');
  const headB = B.children.find((c) => /^Headline/.test(c.name));
  build(headB, [
    ['word', 'Hey Ada — send me'],
    ['chip', 'anything money'],
    ['word', 'and I’ll sort it.'],
  ]);

  for (const S of [A, B]) {
    S.resize(390, 844);
    const nav = S.children.find((c) => /BottomNav/.test(c.name));
    if (nav) nav.y = 844 - nav.height;
    let flow = S.paddingTop + S.paddingBottom;
    for (const c of S.children) if (c.layoutPositioning !== 'ABSOLUTE') flow += c.height;
    const head = S.children.find((c) => /^Headline/.test(c.name));
    log.push(
      S.name +
        ': headline ' +
        Math.round(head.height) +
        ', flow ' +
        Math.round(flow) +
        '/' +
        S.height +
        (flow <= S.height ? ' FITS' : ' OVER by ' + Math.round(flow - S.height)),
    );
  }

  return JSON.stringify(log);
})();
