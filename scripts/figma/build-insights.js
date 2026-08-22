(async () => {
  /* INSIGHTS — the analysis screen. The donut moved here from Home (user, 2026-08-13),
     and this is where it belongs: analysis on the analysis screen.

     ── READ FROM THE RECORDING (Screen Recording 2026-08-14 085049.mp4, 13 frames
        at 4fps) ──────────────────────────────────────────────────────────────────
     The interaction the user pointed at ("this overview and interaction is what i
     need"):

       · The MONTH is scrubbed HORIZONTALLY — July <- August -> September, the
         neighbours visible and dimmed either side of the active one. Not a dropdown,
         not tabs: a continuous strip you drag.
       · Scrubbing re-draws the donut, COUNTS the centre total between values
         ($12.8K -> $11.8K -> $9.8K -> $9.2K across frames 1-6), and updates the
         legend in place. Nothing is replaced; the same objects change.
       · A ZERO category keeps its legend row ("Education $0", "Clothes $0") but its
         ARC VANISHES. That is the honest treatment — a 0% arc would still occupy
         angle and lie about the split.
       · The donut is thick-stroked with ROUNDED CAPS and GAPS between arcs, so each
         segment reads as its own object rather than a slice of a pie.

     ── READ FROM THE STILLS ────────────────────────────────────────────────────
       · The AI overview is PROSE with the figures inline and coloured (INsights 02,
         and the Moonbeam reference the user called out: "the ai overview should be in
         text like this"). NOT a grid of stat cards. This is the same signature as
         Home's headline, so the coach's voice is consistent across screens.
       · A financial-health bar: bad -> fair -> good -> great, with a marker at the
         score (INsights 02).
       · Period toggle Week / Month / Year (INsights 04, 05).

     ── WHY DonutSpend IS NOT USED ──────────────────────────────────────────────
     The existing `DonutSpend` (295:5134) is three ELLIPSE arcs at innerRadius 0.62
     with `strokeCap: NONE` and no gaps — a pie with a hole, in the old three-tone
     rank system. The recording needs rounded caps, gaps, and ten hues. Rather than
     fight the component, the arcs are drawn here as stroked ellipses with
     `strokeCap: ROUND`, which is what produces the capsule look. Recorded as a task
     to replace the component itself.

     ── FIGURES ─────────────────────────────────────────────────────────────────
     Consistent with Home, which is the same month: out ₦186,400. The six category
     amounts sum to exactly that, because a donut whose arcs do not sum to its own
     centre total is the fastest way to lose a user's trust in the numbers.

     ── MOTION SPEC (Figma cannot hold it; contract for `ship`) ──────────────────
     1. MONTH SCRUB. 1:1 with the finger, per apple-design §2 — the strip follows the
        drag, it does not jump on release. Momentum projection on release
        (decelerationRate 0.998) then snap to the projected month, NOT the nearest
        one to the release point. Velocity handed to the spring so there is no seam.
     2. ARC REDRAW. Each arc animates its sweep to the new value, 450ms
        --motion-ease-out, staggered 40ms in legend order. Interruptible: a second
        scrub retargets from the CURRENT sweep, never restarts from zero.
     3. CENTRE TOTAL. Counts between the old and new value over the same 450ms,
        tabular figures so no digit shifts width. The count is the thing that makes
        the scrub feel like one continuous dataset rather than a page swap.
     4. A CATEGORY GOING TO ZERO. Its arc sweeps to 0 and its legend amount counts to
        ₦0; the legend ROW stays. Never fade the row out — the row disappearing would
        read as "this category is gone", when the fact is "you spent nothing here".
     5. REDUCED MOTION. No count-up, no stagger; arcs cross-fade to their new sweep.

     Two frames: populated, and empty. */
  for (const s of ['Regular', 'Medium', 'SemiBold', 'Bold']) {
    await figma.loadFontAsync({ family: 'Plus Jakarta Sans', style: s });
  }
  for (const s of ['SemiBold', 'Bold', 'ExtraBold']) {
    await figma.loadFontAsync({ family: 'Syne', style: s });
  }

  const page = figma.root.children.find((p) => p.name === 'Mobile Design');
  for (const c of [...page.children]) if (/^Insights \//.test(c.name)) c.remove();

  const NAV = await figma.getNodeByIdAsync('274:4721');
  const SEG = await figma.getNodeByIdAsync('152:1342');

  const V = {};
  for (const v of await figma.variables.getLocalVariablesAsync()) if (!V[v.name]) V[v.name] = v;
  const bind = (n, name, stroke) => {
    const v = V[name];
    if (!v) return;
    const k = stroke ? 'strokes' : 'fills';
    if (!(k in n)) return;
    const a = JSON.parse(JSON.stringify(n[k]));
    if (!a.length) a.push({ type: 'SOLID', color: { r: 0, g: 0, b: 0 } });
    a[0] = figma.variables.setBoundVariableForPaint(a[0], 'color', v);
    n[k] = a;
  };
  const key = (set, p) =>
    Object.keys(set.componentPropertyDefinitions || {}).find((k) => k.startsWith(p));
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
  const icon = async (parent, id, size, colorVar) => {
    const comp = await figma.getNodeByIdAsync(id);
    const inst = comp.createInstance();
    inst.resize(size, size);
    /* Twotone glyphs are STROKED, not filled — binding fills alone paints nothing.
       That cost a whole render pass earlier today. */
    for (const n of [inst, ...inst.findAll(() => true)]) {
      if ('strokes' in n && Array.isArray(n.strokes) && n.strokes.length) {
        bind(n, colorVar, true);
      } else if ('fills' in n && Array.isArray(n.fills) && n.fills.length) {
        bind(n, colorVar);
      }
    }
    parent.appendChild(inst);
    return inst;
  };

  /* ── The data. Amounts sum to ₦186,400, matching Home's "this month out". ── */
  const SPEND = [
    { name: 'Rent', hue: 'indigo', amount: 70000, label: '₦70,000' },
    { name: 'Groceries', hue: 'citron', amount: 38400, label: '₦38,400' },
    { name: 'Transport', hue: 'teal', amount: 26000, label: '₦26,000' },
    { name: 'Dining', hue: 'coral', amount: 21500, label: '₦21,500' },
    { name: 'Data', hue: 'indigo', amount: 12500, label: '₦12,500' },
    { name: 'Shopping', hue: 'magenta', amount: 18000, label: '₦18,000' },
    /* Zero, and it KEEPS its legend row — the recording's honest treatment. Its arc
       is simply absent, because a 0% arc would still occupy angle and misstate the
       split. */
    { name: 'Health', hue: 'pink', amount: 0, label: '₦0' },
  ];
  /* Rent and Data both resolve to indigo (bills family). In a LEGEND that is fine —
     the names disambiguate — but two indigo arcs adjacent in the ring would read as
     one segment, so the draw order interleaves them. */
  const ORDER = ['Rent', 'Groceries', 'Transport', 'Dining', 'Shopping', 'Data', 'Health'];
  const total = SPEND.reduce((s, c) => s + c.amount, 0);

  /* ── The donut, drawn rather than instanced ──
     Stroked ellipses with ROUND caps. `arcData.innerRadius = 1` collapses the ellipse
     to a hairline path so the STROKE is the whole visible arc — that is what allows a
     round cap and a real gap. A filled ring cannot have either. */
  const donut = (parent, size, thickness) => {
    const wrap = figma.createFrame();
    wrap.name = 'DonutSpend';
    wrap.resize(size, size);
    wrap.fills = [];
    wrap.clipsContent = false;
    parent.appendChild(wrap);

    /* The track: a full ring at the same weight, so an absent arc reads as "nothing
       here" rather than a hole in the drawing. */
    const track = figma.createEllipse();
    track.name = 'Track';
    track.resize(size, size);
    track.fills = [];
    track.strokes = [{ type: 'SOLID', color: { r: 0, g: 0, b: 0 } }];
    bind(track, 'surface-2', true);
    track.strokeWeight = thickness;
    track.arcData = { startingAngle: 0, endingAngle: Math.PI * 2, innerRadius: 1 };
    wrap.appendChild(track);
    track.x = 0;
    track.y = 0;

    /* GAP_RAD is the visual gap between segments. The round caps extend HALF the
       stroke weight past each end, so the gap has to exceed the two caps or the
       segments touch and the ring closes up again. */
    const GAP_RAD = (thickness * 1.15) / (size / 2);
    let angle = -Math.PI / 2; /* 12 o'clock: the reference starts the largest arc there */

    for (const nm of ORDER) {
      const c = SPEND.find((x) => x.name === nm);
      if (!c || c.amount === 0) continue; /* zero -> no arc at all */
      const sweep = (c.amount / total) * Math.PI * 2;
      /* Guard: a segment smaller than the gap would render as a dot or invert. */
      const drawn = Math.max(sweep - GAP_RAD, GAP_RAD * 0.5);
      const arc = figma.createEllipse();
      arc.name = 'Arc / ' + c.name;
      arc.resize(size, size);
      arc.fills = [];
      arc.strokes = [{ type: 'SOLID', color: { r: 0, g: 0, b: 0 } }];
      bind(arc, 'category/' + c.hue, true);
      arc.strokeWeight = thickness;
      arc.strokeCap = 'ROUND';
      arc.arcData = {
        startingAngle: angle,
        endingAngle: angle + drawn,
        innerRadius: 1,
      };
      wrap.appendChild(arc);
      arc.x = 0;
      arc.y = 0;
      angle += sweep;
    }

    /* The centre: the period total. This is the value the scrub counts between. */
    const centre = figma.createFrame();
    centre.name = 'CentreTotal';
    centre.layoutMode = 'VERTICAL';
    centre.itemSpacing = 2;
    centre.counterAxisAlignItems = 'CENTER';
    centre.primaryAxisAlignItems = 'CENTER';
    centre.fills = [];
    wrap.appendChild(centre);
    centre.layoutSizingHorizontal = 'HUG';
    centre.layoutSizingVertical = 'HUG';

    const cap = figma.createText();
    cap.fontName = { family: 'Plus Jakarta Sans', style: 'SemiBold' };
    cap.characters = 'SPENT';
    cap.fontSize = 10;
    cap.lineHeight = { value: 14, unit: 'PIXELS' };
    cap.letterSpacing = { value: 8, unit: 'PERCENT' };
    bind(cap, 'text-faint');
    centre.appendChild(cap);
    cap.textAutoResize = 'WIDTH_AND_HEIGHT';

    /* ₦ split from the figure: Syne's naira has a 21px advance but draws wider, so
       pairing it with a digit collides. Symbol in Plus Jakarta, figure in Syne. */
    const row = figma.createFrame();
    row.name = 'Figure';
    row.layoutMode = 'HORIZONTAL';
    row.itemSpacing = 3;
    row.counterAxisAlignItems = 'BASELINE';
    row.fills = [];
    centre.appendChild(row);
    row.layoutSizingHorizontal = 'HUG';
    row.layoutSizingVertical = 'HUG';
    const sym = figma.createText();
    sym.fontName = { family: 'Plus Jakarta Sans', style: 'Bold' };
    sym.characters = '₦';
    sym.fontSize = 20;
    sym.lineHeight = { value: 34, unit: 'PIXELS' };
    bind(sym, 'text');
    row.appendChild(sym);
    sym.textAutoResize = 'WIDTH_AND_HEIGHT';
    const fig = figma.createText();
    fig.fontName = { family: 'Syne', style: 'ExtraBold' };
    fig.characters = '186,400';
    fig.fontSize = 28;
    fig.lineHeight = { value: 34, unit: 'PIXELS' };
    fig.letterSpacing = { value: -2, unit: 'PERCENT' };
    bind(fig, 'text');
    row.appendChild(fig);
    fig.textAutoResize = 'WIDTH_AND_HEIGHT';

    centre.x = (size - centre.width) / 2;
    centre.y = (size - centre.height) / 2;
    return wrap;
  };

  /* ── A screen shell ── */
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
    S.paddingBottom = 120; /* the pinned chrome's height */
    S.itemSpacing = 0;
    S.clipsContent = true;
    bind(S, 'bg');
    page.appendChild(S);
    S.x = x;
    S.y = 0;

    const top = figma.createFrame();
    top.name = 'TopRow';
    top.layoutMode = 'HORIZONTAL';
    top.counterAxisAlignItems = 'CENTER';
    top.primaryAxisAlignItems = 'SPACE_BETWEEN';
    top.fills = [];
    S.appendChild(top);
    top.layoutSizingHorizontal = 'FILL';
    top.layoutSizingVertical = 'HUG';
    const h = txt(top, 'Insights', 22, 'Syne', 'ExtraBold', 'text', 28, -2);
    h.layoutSizingHorizontal = 'FILL';

    /* Period toggle. A SegmentedControl, not tabs: Week/Month/Year are the same
       question at three resolutions, which is exactly what a segmented control says. */
    const segV = SEG.children.find((c) => /Segments=3/.test(c.name));
    const seg = segV.createInstance();
    seg.name = 'Period';
    top.appendChild(seg);
    seg.layoutSizingHorizontal = 'FIXED';
    seg.resize(168, seg.height);
    for (const t of seg.findAll((n) => n.type === 'TEXT')) {
      if (t.fontName.family === 'Inter') {
        t.fontName = { family: 'Plus Jakarta Sans', style: 'SemiBold' };
      }
      if (t.lineHeight.unit === 'AUTO') t.lineHeight = { value: 18, unit: 'PIXELS' };
    }
    const segLabels = seg.findAll((n) => n.type === 'TEXT');
    const want = ['Week', 'Month', 'Year'];
    for (let i = 0; i < Math.min(segLabels.length, 3); i++) {
      segLabels[i].characters = want[i];
    }
    return S;
  };

  /* ── The month scrub. Neighbours dimmed either side of the active month, which is
     what tells you it is draggable — a lone centred label looks static. ── */
  const monthScrub = (S) => {
    const strip = figma.createFrame();
    strip.name = 'MonthScrub';
    strip.layoutMode = 'HORIZONTAL';
    strip.itemSpacing = 28;
    strip.counterAxisAlignItems = 'CENTER';
    strip.primaryAxisAlignItems = 'CENTER';
    strip.fills = [];
    strip.clipsContent = true;
    S.appendChild(strip);
    strip.layoutSizingHorizontal = 'FILL';
    strip.layoutSizingVertical = 'HUG';
    for (const [m, active] of [['July', false], ['August', true], ['September', false]]) {
      const t = figma.createText();
      t.name = 'Month / ' + m;
      t.fontName = { family: 'Plus Jakarta Sans', style: active ? 'Bold' : 'Regular' };
      t.characters = m;
      t.fontSize = active ? 17 : 15;
      t.lineHeight = { value: 24, unit: 'PIXELS' };
      bind(t, active ? 'text' : 'text-faint');
      strip.appendChild(t);
      t.textAutoResize = 'WIDTH_AND_HEIGHT';
    }
    return strip;
  };

  /* ── The legend. Two columns, dot + name + amount. No pills: the dot IS the
     identity, and a pill round every row would be six containers doing nothing. ── */
  const legend = (S) => {
    const grid = figma.createFrame();
    grid.name = 'Legend';
    grid.layoutMode = 'HORIZONTAL';
    grid.layoutWrap = 'WRAP';
    grid.itemSpacing = 12;
    grid.counterAxisSpacing = 14;
    grid.fills = [];
    S.appendChild(grid);
    grid.layoutSizingHorizontal = 'FILL';
    grid.layoutSizingVertical = 'HUG';

    for (const c of SPEND) {
      const row = figma.createFrame();
      row.name = 'LegendRow / ' + c.name;
      row.layoutMode = 'HORIZONTAL';
      row.itemSpacing = 8;
      row.counterAxisAlignItems = 'CENTER';
      row.fills = [];
      grid.appendChild(row);
      /* Two columns inside a 350px frame with a 12px gap = 169 each. */
      row.layoutSizingHorizontal = 'FIXED';
      row.resize(169, row.height);
      row.layoutSizingVertical = 'HUG';

      const dot = figma.createEllipse();
      dot.name = 'Dot';
      dot.resize(8, 8);
      /* A ZERO category keeps a dot, but hollow — filled would claim it has a share
         of the ring, and it has none. */
      if (c.amount === 0) {
        dot.fills = [];
        dot.strokes = [{ type: 'SOLID', color: { r: 0, g: 0, b: 0 } }];
        bind(dot, 'category/' + c.hue, true);
        dot.strokeWeight = 1.5;
      } else {
        bind(dot, 'category/' + c.hue);
      }
      row.appendChild(dot);

      const nm = figma.createText();
      nm.fontName = { family: 'Plus Jakarta Sans', style: 'Medium' };
      nm.characters = c.name;
      nm.fontSize = 13;
      nm.lineHeight = { value: 18, unit: 'PIXELS' };
      bind(nm, c.amount === 0 ? 'text-faint' : 'text');
      row.appendChild(nm);
      nm.layoutSizingHorizontal = 'FILL';
      nm.textAutoResize = 'HEIGHT';

      const amt = figma.createText();
      amt.fontName = { family: 'Plus Jakarta Sans', style: 'SemiBold' };
      amt.characters = c.label;
      amt.fontSize = 13;
      amt.lineHeight = { value: 18, unit: 'PIXELS' };
      /* Money stays `text`, never the category hue and never green/red — the money
         rule. The dot carries the identity; the figure carries the fact. */
      bind(amt, c.amount === 0 ? 'text-faint' : 'text');
      row.appendChild(amt);
      amt.textAutoResize = 'WIDTH_AND_HEIGHT';
      amt.textAlignHorizontal = 'RIGHT';
    }
    return grid;
  };

  /* ── The AI overview: PROSE with inline coloured figures. The user was explicit —
     "the ai overview should be in text like this". Same signature as Home's headline,
     so the coach sounds like one voice across screens. ── */
  const overview = (S) => {
    const head = figma.createFrame();
    head.name = 'OverviewHead';
    head.layoutMode = 'HORIZONTAL';
    head.itemSpacing = 6;
    head.counterAxisAlignItems = 'CENTER';
    head.fills = [];
    S.appendChild(head);
    head.layoutSizingHorizontal = 'FILL';
    head.layoutSizingVertical = 'HUG';
    const lbl = txt(head, "WHAT I'M SEEING", 10, 'Plus Jakarta Sans', 'SemiBold', 'text-faint', 14, 8);
    lbl.textCase = 'UPPER';
    lbl.layoutSizingHorizontal = 'FILL';

    sp(S, 8);

    /* WRAP row of runs, so a coloured figure can sit inside the sentence. Figma has
       no inline-flow text, so each run is its own node. */
    const body = figma.createFrame();
    body.name = 'Overview / prose';
    body.layoutMode = 'HORIZONTAL';
    body.layoutWrap = 'WRAP';
    body.itemSpacing = 5;
    body.counterAxisSpacing = 3;
    body.counterAxisAlignItems = 'CENTER';
    body.fills = [];
    S.appendChild(body);
    body.layoutSizingHorizontal = 'FILL';
    body.layoutSizingVertical = 'HUG';

    /* The figures are coloured by their CATEGORY, so the sentence and the ring agree
       — "Rent" in the prose is the same indigo as its arc. That is the whole reason
       to colour a figure at all; a decorative highlight would be noise. */
    const RUNS = [
      ['Rent', 'plain'],
      ['took', 'plain'],
      ['₦70,000', 'indigo'],
      ['—', 'plain'],
      ['38%', 'indigo'],
      ['of everything you spent.', 'plain'],
      ['Dining', 'plain'],
      ['is up', 'plain'],
      ['18%', 'coral'],
      ['on July, and', 'plain'],
      ['Transport', 'plain'],
      ['fell', 'plain'],
      ['₦9,000', 'teal'],
      ['.', 'plain'],
    ];
    for (const [text, tone] of RUNS) {
      const t = figma.createText();
      t.fontName = { family: 'Plus Jakarta Sans', style: tone === 'plain' ? 'Regular' : 'Bold' };
      t.characters = text;
      t.fontSize = 16;
      t.lineHeight = { value: 24, unit: 'PIXELS' };
      /* `-text` step, not the swatch: the swatch clears 3:1 as a glyph and FAILS
         4.5:1 as body copy. This is exactly what that ramp step exists for. */
      bind(t, tone === 'plain' ? 'text-muted' : 'cat-' + tone + '/700');
      body.appendChild(t);
      t.textAutoResize = 'WIDTH_AND_HEIGHT';
    }
    return body;
  };

  /* ── Financial health. A four-band scale with a marker, from INsights 02. ──
     Uses the STATUS scale (danger/warning/accent/success), not category hues: this
     is a judgement about one value, which is what status colour is for. Categories
     are identities; a score is a state. */
  const health = async (S) => {
    const card = figma.createFrame();
    card.name = 'FinancialHealth';
    card.layoutMode = 'VERTICAL';
    card.itemSpacing = 12;
    card.paddingLeft = 16;
    card.paddingRight = 16;
    card.paddingTop = 16;
    card.paddingBottom = 16;
    card.cornerRadius = 18;
    bind(card, 'surface-2');
    S.appendChild(card);
    card.layoutSizingHorizontal = 'FILL';
    card.layoutSizingVertical = 'HUG';

    const row = figma.createFrame();
    row.name = 'Head';
    row.layoutMode = 'HORIZONTAL';
    row.counterAxisAlignItems = 'CENTER';
    row.primaryAxisAlignItems = 'SPACE_BETWEEN';
    row.fills = [];
    card.appendChild(row);
    row.layoutSizingHorizontal = 'FILL';
    row.layoutSizingVertical = 'HUG';
    const t1 = txt(row, 'Financial health', 14, 'Plus Jakarta Sans', 'SemiBold', 'text', 20);
    t1.layoutSizingHorizontal = 'FILL';

    const scoreRow = figma.createFrame();
    scoreRow.name = 'Score';
    scoreRow.layoutMode = 'HORIZONTAL';
    scoreRow.itemSpacing = 5;
    scoreRow.counterAxisAlignItems = 'BASELINE';
    scoreRow.fills = [];
    row.appendChild(scoreRow);
    scoreRow.layoutSizingHorizontal = 'HUG';
    scoreRow.layoutSizingVertical = 'HUG';
    const sc = figma.createText();
    sc.fontName = { family: 'Syne', style: 'ExtraBold' };
    sc.characters = '74';
    sc.fontSize = 22;
    sc.lineHeight = { value: 26, unit: 'PIXELS' };
    bind(sc, 'text');
    scoreRow.appendChild(sc);
    sc.textAutoResize = 'WIDTH_AND_HEIGHT';
    const of = figma.createText();
    of.fontName = { family: 'Plus Jakarta Sans', style: 'Regular' };
    of.characters = '/100 · Good';
    of.fontSize = 12;
    of.lineHeight = { value: 26, unit: 'PIXELS' };
    bind(of, 'text-muted');
    scoreRow.appendChild(of);
    of.textAutoResize = 'WIDTH_AND_HEIGHT';

    /* The bar: four bands, the score's own band filled and the rest quiet. The
       reference paints all four at full saturation; that reads as a rainbow and makes
       the marker fight the bands for attention. Only the reached band is solid. */
    const bar = figma.createFrame();
    bar.name = 'HealthBar';
    bar.layoutMode = 'HORIZONTAL';
    bar.itemSpacing = 4;
    bar.fills = [];
    card.appendChild(bar);
    bar.layoutSizingHorizontal = 'FILL';
    bar.layoutSizingVertical = 'HUG';
    const BANDS = [
      ['Bad', 'danger', false],
      ['Fair', 'warning', false],
      ['Good', 'success', true],
      ['Great', 'success', false],
    ];
    for (const [, token, reached] of BANDS) {
      const seg = figma.createFrame();
      seg.name = 'Band';
      seg.resize(10, 8);
      seg.cornerRadius = 999;
      bind(seg, reached ? token : 'border');
      bar.appendChild(seg);
      seg.layoutSizingHorizontal = 'FILL';
    }

    const labels = figma.createFrame();
    labels.name = 'BandLabels';
    labels.layoutMode = 'HORIZONTAL';
    labels.itemSpacing = 4;
    labels.fills = [];
    card.appendChild(labels);
    labels.layoutSizingHorizontal = 'FILL';
    labels.layoutSizingVertical = 'HUG';
    for (const [name, , reached] of BANDS) {
      const l = figma.createText();
      l.fontName = { family: 'Plus Jakarta Sans', style: reached ? 'SemiBold' : 'Regular' };
      l.characters = name;
      l.fontSize = 11;
      l.lineHeight = { value: 14, unit: 'PIXELS' };
      bind(l, reached ? 'text' : 'text-faint');
      labels.appendChild(l);
      l.layoutSizingHorizontal = 'FILL';
      l.textAutoResize = 'HEIGHT';
    }
    return card;
  };

  const pinChrome = (S, nav) => {
    nav.layoutPositioning = 'ABSOLUTE';
    nav.layoutSizingHorizontal = 'FIXED';
    nav.resize(390, nav.height);
    nav.x = 0;
    nav.y = S.height - nav.height;
    nav.constraints = { horizontal: 'STRETCH', vertical: 'MAX' };
  };

  /* ══════════════ 1 · Insights, populated ══════════════ */
  const A = await screen('Insights / 1 · Populated', 4500);
  sp(A, 14);
  monthScrub(A);
  sp(A, 10);

  const dWrap = figma.createFrame();
  dWrap.name = 'DonutWrap';
  dWrap.layoutMode = 'HORIZONTAL';
  dWrap.primaryAxisAlignItems = 'CENTER';
  dWrap.counterAxisAlignItems = 'CENTER';
  dWrap.fills = [];
  A.appendChild(dWrap);
  dWrap.layoutSizingHorizontal = 'FILL';
  dWrap.layoutSizingVertical = 'HUG';
  donut(dWrap, 196, 16);

  sp(A, 16);
  legend(A);
  sp(A, 22);
  overview(A);
  sp(A, 20);
  await health(A);

  const navV = NAV.children.find((c) => /ActiveTab=Insights/.test(c.name));
  const nav = navV.createInstance();
  nav.name = 'BottomNav + Composer';
  A.appendChild(nav);
  pinChrome(A, nav);

  /* ══════════════ 2 · Insights, empty ══════════════ */
  const B = await screen('Insights / 2 · Empty', 4950);
  sp(B, 14);
  monthScrub(B);
  sp(B, 30);

  /* An UNFILLED ring: the shape of the answer, with no answer in it yet. Better than
     hiding the donut, because the user learns where the chart will be. */
  const eWrap = figma.createFrame();
  eWrap.name = 'DonutWrap';
  eWrap.layoutMode = 'HORIZONTAL';
  eWrap.primaryAxisAlignItems = 'CENTER';
  eWrap.counterAxisAlignItems = 'CENTER';
  eWrap.fills = [];
  B.appendChild(eWrap);
  eWrap.layoutSizingHorizontal = 'FILL';
  eWrap.layoutSizingVertical = 'HUG';
  const ring = figma.createFrame();
  ring.name = 'DonutSpend / empty';
  ring.resize(196, 196);
  ring.fills = [];
  eWrap.appendChild(ring);
  const track = figma.createEllipse();
  track.name = 'Track';
  track.resize(196, 196);
  track.fills = [];
  track.strokes = [{ type: 'SOLID', color: { r: 0, g: 0, b: 0 } }];
  bind(track, 'surface-2', true);
  track.strokeWeight = 16;
  track.arcData = { startingAngle: 0, endingAngle: Math.PI * 2, innerRadius: 1 };
  ring.appendChild(track);
  const zc = figma.createFrame();
  zc.name = 'CentreTotal';
  zc.layoutMode = 'VERTICAL';
  zc.itemSpacing = 2;
  zc.counterAxisAlignItems = 'CENTER';
  zc.fills = [];
  ring.appendChild(zc);
  zc.layoutSizingHorizontal = 'HUG';
  zc.layoutSizingVertical = 'HUG';
  const zcap = figma.createText();
  zcap.fontName = { family: 'Plus Jakarta Sans', style: 'SemiBold' };
  zcap.characters = 'SPENT';
  zcap.fontSize = 10;
  zcap.lineHeight = { value: 14, unit: 'PIXELS' };
  zcap.letterSpacing = { value: 8, unit: 'PERCENT' };
  bind(zcap, 'text-faint');
  zc.appendChild(zcap);
  zcap.textAutoResize = 'WIDTH_AND_HEIGHT';
  const zrow = figma.createFrame();
  zrow.layoutMode = 'HORIZONTAL';
  zrow.itemSpacing = 3;
  zrow.counterAxisAlignItems = 'BASELINE';
  zrow.fills = [];
  zc.appendChild(zrow);
  zrow.layoutSizingHorizontal = 'HUG';
  zrow.layoutSizingVertical = 'HUG';
  const zsym = figma.createText();
  zsym.fontName = { family: 'Plus Jakarta Sans', style: 'Bold' };
  zsym.characters = '₦';
  zsym.fontSize = 20;
  zsym.lineHeight = { value: 34, unit: 'PIXELS' };
  bind(zsym, 'text-muted');
  zrow.appendChild(zsym);
  zsym.textAutoResize = 'WIDTH_AND_HEIGHT';
  const zfig = figma.createText();
  zfig.fontName = { family: 'Syne', style: 'ExtraBold' };
  zfig.characters = '0';
  zfig.fontSize = 28;
  zfig.lineHeight = { value: 34, unit: 'PIXELS' };
  bind(zfig, 'text-muted');
  zrow.appendChild(zfig);
  zfig.textAutoResize = 'WIDTH_AND_HEIGHT';
  zc.x = (196 - zc.width) / 2;
  zc.y = (196 - zc.height) / 2;

  sp(B, 26);
  const eb = figma.createFrame();
  eb.name = 'EmptyCopy';
  eb.layoutMode = 'VERTICAL';
  eb.itemSpacing = 8;
  eb.counterAxisAlignItems = 'CENTER';
  eb.fills = [];
  B.appendChild(eb);
  eb.layoutSizingHorizontal = 'FILL';
  eb.layoutSizingVertical = 'HUG';
  const et = txt(eb, 'Nothing to analyse yet', 18, 'Syne', 'Bold', 'text', 24, -2);
  et.textAlignHorizontal = 'CENTER';
  const eb2 = txt(
    eb,
    'Forward a few bank alerts and I’ll show you where your money actually goes — by category, month over month.',
    14,
    'Plus Jakarta Sans',
    'Regular',
    'text-muted',
    20,
  );
  eb2.textAlignHorizontal = 'CENTER';

  const nav2 = navV.createInstance();
  nav2.name = 'BottomNav + Composer';
  B.appendChild(nav2);
  pinChrome(B, nav2);

  /* Report the flow height so overflow is caught here, not in a render. */
  const measure = (S) => {
    let f = S.paddingTop + S.paddingBottom;
    for (const c of S.children) if (c.layoutPositioning !== 'ABSOLUTE') f += c.height;
    return Math.round(f);
  };
  return JSON.stringify({
    populated: A.id,
    empty: B.id,
    total: total,
    flowA: measure(A) + '/844' + (measure(A) <= 844 ? ' FITS' : ' OVER'),
    flowB: measure(B) + '/844' + (measure(B) <= 844 ? ' FITS' : ' OVER'),
  });
})();
