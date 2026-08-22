(async () => {
  /* A swatch board, so the palette can be JUDGED rather than trusted. Numbers prove
     it is legible; only looking at it proves it is not ugly.

     Three rows per hue, because a colour that works as a 12px arc can fail as a 20px
     badge and vice versa — and the whole point of this palette is that the same hue
     appears in all three places on the Insights screen:
       · a donut ARC (12px thick, on bg)
       · a legend DOT beside a name (8px)
       · a category BADGE carrying a white glyph (20px disc)
     Plus the 100 tint and the 700 text shade, which is where the naming pays off. */
  for (const s of ['Regular', 'Medium', 'SemiBold', 'Bold']) {
    await figma.loadFontAsync({ family: 'Plus Jakarta Sans', style: s });
  }
  await figma.loadFontAsync({ family: 'Syne', style: 'ExtraBold' });

  const page = figma.root.children.find((p) => p.name === 'Style Guide');
  for (const c of [...page.children]) if (c.name === 'Category Palette') c.remove();

  const V = {};
  for (const v of await figma.variables.getLocalVariablesAsync()) if (!V[v.name]) V[v.name] = v;
  const bind = (n, name) => {
    const v = V[name];
    if (!v) return false;
    const a = JSON.parse(JSON.stringify(n.fills));
    if (!a.length) a.push({ type: 'SOLID', color: { r: 0, g: 0, b: 0 } });
    a[0] = figma.variables.setBoundVariableForPaint(a[0], 'color', v);
    n.fills = a;
    return true;
  };
  const txt = (parent, chars, size, style, token, lh) => {
    const t = figma.createText();
    t.fontName = { family: 'Plus Jakarta Sans', style };
    t.characters = chars;
    t.fontSize = size;
    t.lineHeight = { value: lh || Math.round(size * 1.4), unit: 'PIXELS' };
    bind(t, token);
    parent.appendChild(t);
    t.textAutoResize = 'WIDTH_AND_HEIGHT';
    return t;
  };

  const CATS = ['coral', 'amber', 'olive', 'green', 'teal', 'cyan', 'indigo', 'violet', 'magenta', 'rose'];
  const USE = {
    coral: 'Dining',
    amber: 'Bills',
    olive: 'Groceries',
    green: 'Salary',
    teal: 'Transport',
    cyan: 'Data & airtime',
    indigo: 'Rent',
    violet: 'Entertainment',
    magenta: 'Shopping',
    rose: 'Health',
  };

  const board = figma.createFrame();
  board.name = 'Category Palette';
  board.layoutMode = 'VERTICAL';
  board.itemSpacing = 20;
  board.paddingLeft = 32;
  board.paddingRight = 32;
  board.paddingTop = 32;
  board.paddingBottom = 32;
  board.cornerRadius = 24;
  bind(board, 'bg');
  page.appendChild(board);
  board.layoutSizingHorizontal = 'HUG';
  board.layoutSizingVertical = 'HUG';
  const last = page.children.filter((c) => c !== board);
  board.x = last.length ? Math.max(...last.map((c) => c.x + c.width)) + 120 : 0;
  board.y = 0;

  const h = txt(board, 'Category palette — 10 hues', 24, 'Bold', 'text', 30);
  h.fontName = { family: 'Syne', style: 'ExtraBold' };
  txt(
    board,
    'One narrow saturation band (0.66–0.73) so ten hues read as one family. Lightness solved per hue so a white 12px glyph clears 3:1. Every pair ≥22° apart, so no two donut neighbours can be confused.',
    13,
    'Regular',
    'text-muted',
    19,
  ).resize(720, 19);

  /* Header row, so each column says what it is proving. */
  const head = figma.createFrame();
  head.name = 'Head';
  head.layoutMode = 'HORIZONTAL';
  head.itemSpacing = 16;
  head.counterAxisAlignItems = 'CENTER';
  head.fills = [];
  board.appendChild(head);
  head.layoutSizingVertical = 'HUG';
  for (const [label, w] of [
    ['NAME', 120],
    ['ARC 12px', 140],
    ['DOT + name', 190],
    ['BADGE', 70],
    ['100 tint', 90],
    ['700 as text', 110],
  ]) {
    const c = txt(head, label, 10, 'SemiBold', 'text-faint', 14);
    c.textCase = 'UPPER';
    c.letterSpacing = { value: 8, unit: 'PERCENT' };
    c.resize(w, 14);
  }

  for (const name of CATS) {
    const row = figma.createFrame();
    row.name = 'Row / ' + name;
    row.layoutMode = 'HORIZONTAL';
    row.itemSpacing = 16;
    row.counterAxisAlignItems = 'CENTER';
    row.fills = [];
    board.appendChild(row);
    row.layoutSizingVertical = 'HUG';

    const nm = txt(row, name, 14, 'SemiBold', 'text', 20);
    nm.resize(120, 20);

    /* 1. The arc, at the donut's real stroke weight. */
    const arcWrap = figma.createFrame();
    arcWrap.name = 'ArcSample';
    arcWrap.resize(140, 28);
    arcWrap.fills = [];
    row.appendChild(arcWrap);
    const arc = figma.createRectangle();
    arc.resize(140, 12);
    arc.cornerRadius = 999;
    bind(arc, 'category/' + name);
    arcWrap.appendChild(arc);
    arc.y = 8;

    /* 2. Legend dot + the category name, the Insights legend pattern. */
    const legend = figma.createFrame();
    legend.name = 'LegendSample';
    legend.layoutMode = 'HORIZONTAL';
    legend.itemSpacing = 8;
    legend.counterAxisAlignItems = 'CENTER';
    legend.fills = [];
    row.appendChild(legend);
    legend.layoutSizingVertical = 'HUG';
    const dot = figma.createEllipse();
    dot.resize(8, 8);
    bind(dot, 'category/' + name);
    legend.appendChild(dot);
    const ln = txt(legend, USE[name], 14, 'Medium', 'text', 20);
    legend.resize(190, legend.height);
    ln.resize(160, 20);

    /* 3. The badge: a white glyph on the swatch, at the size CategoryChip uses. */
    const badge = figma.createFrame();
    badge.name = 'BadgeSample';
    badge.resize(20, 20);
    badge.layoutMode = 'HORIZONTAL';
    badge.primaryAxisAlignItems = 'CENTER';
    badge.counterAxisAlignItems = 'CENTER';
    badge.cornerRadius = 999;
    bind(badge, 'category/' + name);
    row.appendChild(badge);
    const wrap = figma.createFrame();
    wrap.name = 'BadgeCell';
    wrap.resize(70, 20);
    wrap.fills = [];
    row.appendChild(wrap);

    /* 4. The 100 tint, as a row background would use it. */
    const tint = figma.createFrame();
    tint.name = 'Tint100';
    tint.resize(90, 28);
    tint.cornerRadius = 8;
    bind(tint, 'cat-' + name + '/100');
    row.appendChild(tint);

    /* 5. The 700, as the category NAME itself would be coloured. A 500 passes behind
          a glyph but fails 4.5:1 as small text — this step is why the ramp exists. */
    const shade = txt(row, USE[name], 14, 'SemiBold', 'cat-' + name + '/700', 20);
    shade.resize(110, 20);
  }

  return JSON.stringify({ id: board.id, x: board.x, w: Math.round(board.width) });
})();
