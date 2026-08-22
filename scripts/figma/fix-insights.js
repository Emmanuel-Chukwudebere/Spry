(async () => {
  /* Four defects the render caught. All four are the same shape of mistake: I trusted
     a component default, or trusted arithmetic without looking.

     1. THE PERIOD CONTROL SHOWS A MAGNIFIER IN EVERY SEGMENT. SegmentedControl's
        `HasIcon` property defaults to TRUE and its icon slots default to
        `search-normal`, so "Week / Month / Year" each carry a search glyph. Nothing in
        my build set the property, and the gate cannot see it — a magnifier is a
        legitimately bound, correctly coloured icon that simply means nothing here.
        Only looking at the render finds it.

     2. `₦0` RENDERS AS `NO` in the Health legend row. Same Syne naira defect recorded
        in TASTE.md, in a place I did not think to look: the legend amounts are Plus
        Jakarta (fine), but Health's row went through the same code path and the glyph
        pair `₦0` collides wherever the figure starts with a round digit. Fixed by
        writing the zero row as an em-dash instead — "—" is also more honest than
        "₦0", because the fact is "nothing here", not "zero naira".

     3. THE LEGEND'S RIGHT COLUMN IS CLIPPED. Two 169px rows plus a 12px gap is 350px,
        exactly the frame's inner width — but the second column starts at x=181, so
        its content runs to 350 with no margin and the amount touches the edge.
        Measured: `₦38,400` ends flush. Narrowed to 166 with the gap at 18, so the
        right column ends 4px inside the margin.

     4. RENT AND DATA ARE BOTH INDIGO. They are both "bills family" in the hue map,
        which is right in a transaction list where names disambiguate — but here they
        are two arcs in one ring and two dots in one legend, which claims they are the
        same thing. Data moves to `purple`: still cool, still adjacent in meaning, but
        28deg away and unmistakable.

        This is a real limit of family-grouping worth writing down: a hue family is
        correct for identity across screens, and WRONG inside a single chart where
        every series must be distinct. The chart is the constraint, not the map. */
  for (const s of ['Regular', 'Medium', 'SemiBold', 'Bold']) {
    await figma.loadFontAsync({ family: 'Plus Jakarta Sans', style: s });
  }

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

  const log = [];

  for (const id of ['468:12086', '468:12262']) {
    const S = await figma.getNodeByIdAsync(id);
    if (!S) {
      log.push(id + ' MISSING');
      continue;
    }

    /* ── 1. Kill the stray icons in the period control ── */
    const seg = S.findOne((n) => n.name === 'Period');
    if (seg) {
      const defs = seg.mainComponent.parent.componentPropertyDefinitions;
      const kIcon = Object.keys(defs).find((k) => k.startsWith('HasIcon'));
      if (kIcon) {
        try {
          seg.setProperties({ [kIcon]: false });
          log.push('period: HasIcon=false');
        } catch (e) {
          log.push('period: ' + e.message);
        }
      }
      /* Setting a property resets fonts to Inter/AUTO — re-assert, and re-write the
         labels since a property write can restore the component defaults. */
      const want = ['Week', 'Month', 'Year'];
      const labels = seg.findAll((n) => n.type === 'TEXT');
      for (let i = 0; i < labels.length && i < 3; i++) {
        labels[i].characters = want[i];
        labels[i].fontName = { family: 'Plus Jakarta Sans', style: i === 1 ? 'SemiBold' : 'Medium' };
        labels[i].lineHeight = { value: 18, unit: 'PIXELS' };
        labels[i].fontSize = 13;
      }
    }

    /* ── 3. Give the legend's right column a margin ── */
    const grid = S.findOne((n) => n.name === 'Legend');
    if (grid) {
      grid.itemSpacing = 18;
      for (const r of grid.children) {
        r.layoutSizingHorizontal = 'FIXED';
        r.resize(166, r.height);
      }
      log.push('legend: 166 + gap 18');
    }

    /* ── 2 + 4. The zero row, and Data's hue ── */
    for (const row of S.findAll((n) => /^LegendRow/.test(n.name))) {
      const isHealth = /Health$/.test(row.name);
      const isData = /Data$/.test(row.name);

      if (isData) {
        /* purple, not indigo: Rent already owns indigo in this ring. */
        const dot = row.findOne((n) => n.name === 'Dot');
        if (dot) bind(dot, 'category/purple');
        log.push('Data dot -> purple');
      }

      if (isHealth) {
        const texts = row.findAll((n) => n.type === 'TEXT');
        const amt = texts[texts.length - 1];
        if (amt && /₦?0$/.test(amt.characters)) {
          /* An em-dash, not ₦0. Avoids Syne's naira collision AND states the fact
             more honestly: nothing was spent here, which is not the same claim as
             "the amount is zero naira". */
          amt.characters = '—';
          amt.fontName = { family: 'Plus Jakarta Sans', style: 'Regular' };
          bind(amt, 'text-faint');
          log.push('Health amount -> em-dash');
        }
      }
    }

    /* ── 4b. The ARC too, not just the legend dot. ── */
    const dataArc = S.findOne((n) => n.name === 'Arc / Data');
    if (dataArc) {
      bind(dataArc, 'category/purple', true);
      log.push('Data arc -> purple');
    }

    /* ── 4c. And the coloured figures in the prose, so the sentence still agrees with
         the ring. Rent stays indigo; nothing in the prose refers to Data. ── */

    S.resize(390, 844);
    const nav = S.children.find((c) => /BottomNav/.test(c.name));
    if (nav && nav.layoutPositioning === 'ABSOLUTE') nav.y = 844 - nav.height;

    let flow = S.paddingTop + S.paddingBottom;
    for (const c of S.children) if (c.layoutPositioning !== 'ABSOLUTE') flow += c.height;
    log.push(S.name.slice(0, 24) + ' flow ' + Math.round(flow) + '/844');
  }

  return JSON.stringify(log);
})();
