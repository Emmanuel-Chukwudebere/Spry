(async () => {
  /* Round two on Insights. The first round fixed what I found by reading the build
     script; these were only findable by RENDERING and then MEASURING. Both defects are
     arithmetic, and both were invisible to the gate.

     ── 1. THE CENTRE FIGURE DOES NOT FIT THE RING ──
     Measured: `Figure` is 192px wide (₦ 16 + gap 3 + "186,400" 173). The ring is 196
     across at stroke 16, so the clear inner circle is 196 - 2*16 = 164. A 34px-tall
     line centred in that circle can only use the chord at its edges, not the full
     diameter: 2 * sqrt(82^2 - 17^2) = 160. So the real budget is ~160, and with any
     breathing room, ~148.

     192 into 148 is a factor of 0.77. Syne "186,400" goes 28 -> 21 (173 * 21/28 = 130)
     and the Plus Jakarta ₦ goes 20 -> 15 (16 * 15/20 = 12). 130 + 3 + 12 = 145. Fits,
     with 3px spare against the conservative budget and 15px against the true chord.

     I could instead have grown the ring — a bigger ring is arguably better on a screen
     whose subject IS the ring. Rejected on measurement: the frame is already at 834 of
     844px, so 44px more ring overflows the screen. The number moves, not the ring.

     ── 2. MY OWN LAST FIX MADE THE HUES WORSE ──
     Round one moved Data from indigo to purple because Rent already owned indigo. That
     was right about the collision and wrong about the replacement. The arcs are drawn in
     descending amount order:

       Rent indigo -> Groceries citron -> Transport teal -> Dining coral
         -> Shopping magenta -> Data ??? -> (wraps back to Rent indigo)

     Data's two neighbours in the ring are therefore MAGENTA and INDIGO — and purple sits
     between them in hue. I removed one collision and created two, on both sides. Data
     goes to `amber`: unused in this ring, and warm, so it cannot be confused with either
     neighbour.

     THE GENERAL RULE, now stated properly: a category's hue is its identity ACROSS
     screens, and a chart's requirement is that every series be DISTINCT WITHIN it. With
     ten hues and thirty-odd categories those two demands cannot both be satisfied by a
     static map. So the map keeps identity, and the chart resolves collisions locally —
     nudging only the colliding series to a free hue. That is safe here precisely because
     the legend pairs each swatch with its name, so a locally-reassigned hue is never
     ambiguous. Data stays indigo as a category everywhere else; only this ring differs.

     ── 3. THE COMPOSER PLACEHOLDER IS TOO LONG TO READ ──
     "Ask your coach or log an expense to see the magic of Spry" renders as "Ask your
     coach or log an ex…". A placeholder that truncates mid-word teaches nothing and
     looks broken. Shortened to fit the real width. */
  for (const s of ['Regular', 'Medium', 'SemiBold', 'Bold']) {
    await figma.loadFontAsync({ family: 'Plus Jakarta Sans', style: s });
  }
  for (const s of ['Bold', 'ExtraBold']) await figma.loadFontAsync({ family: 'Syne', style: s });

  const V = {};
  for (const v of await figma.variables.getLocalVariablesAsync()) if (!V[v.name]) V[v.name] = v;
  const bind = (n, token, stroke) => {
    const v = V[token];
    if (!v) return false;
    const k = stroke ? 'strokes' : 'fills';
    if (!(k in n)) return false;
    const a = JSON.parse(JSON.stringify(n[k]));
    if (!a.length) a.push({ type: 'SOLID', color: { r: 0, g: 0, b: 0 } });
    a[0] = figma.variables.setBoundVariableForPaint(a[0], 'color', v);
    n[k] = a;
    return true;
  };

  const log = [];

  for (const id of ['468:12086', '468:12262']) {
    const S = await figma.getNodeByIdAsync(id);
    if (!S) {
      log.push(id + ' MISSING');
      continue;
    }

    /* ── 1. Refit the centre figure ── */
    const fig = S.findOne((n) => n.name === 'Figure');
    if (fig) {
      for (const t of fig.findAll((n) => n.type === 'TEXT')) {
        if (t.characters === '₦') {
          t.fontName = { family: 'Plus Jakarta Sans', style: 'Bold' };
          t.fontSize = 15;
        } else {
          t.fontName = { family: 'Syne', style: 'ExtraBold' };
          t.fontSize = 21;
        }
      }
      /* Measure the RESULT, do not assume the arithmetic. A prediction that is never
         checked is how the last round shipped a 192px block into a 164px hole. */
      const w = Math.round(fig.width);
      const INNER = 196 - 2 * 16;
      log.push(`${S.name.slice(0, 14)} figure ${w}px / inner ${INNER}px ${w <= 148 ? 'FITS' : 'STILL OVER'}`);
    }

    /* ── 1b. RE-CENTRE IT. Shrinking the type was necessary and not sufficient, and this
       is the more instructive half of the bug.

       `CentreTotal` sits inside the 196px `DonutSpend` at a HARDCODED x of 2 — which was
       correct when the block was 192 wide, because (196 - 192) / 2 = 2. Narrowing the
       block to 145 left that 2 behind, so the figure now sat 23px left of the ring's
       axis and ran straight into the coral arc. The first pass even logged "FITS",
       because it measured the only thing it thought was wrong.

       The lesson: a centred child of a non-auto-layout parent is centred only for one
       width. Compute the offset from the parent instead of writing a number, so the next
       size change cannot silently decentre it. */
    const ct = S.findOne((n) => n.name === 'CentreTotal');
    if (ct && ct.parent) {
      const p = ct.parent;
      const nx = Math.round((p.width - ct.width) / 2);
      const ny = Math.round((p.height - ct.height) / 2);
      const was = `${Math.round(ct.x)},${Math.round(ct.y)}`;
      ct.x = nx;
      ct.y = ny;
      log.push(`centre block ${was} -> ${nx},${ny} in ${p.name} ${Math.round(p.width)}x${Math.round(p.height)}`);
    }

    /* ── 2. Data -> amber, arc and legend dot together. Moving one without the other
       makes the legend lie about the ring. ── */
    const arc = S.findOne((n) => n.name === 'Arc / Data');
    if (arc) log.push('Data arc amber: ' + bind(arc, 'category/amber', true));
    const dataRow = S.findOne((n) => /^LegendRow \/ Data$/.test(n.name));
    if (dataRow) {
      const dot = dataRow.findOne((n) => n.name === 'Dot');
      if (dot) log.push('Data dot amber: ' + bind(dot, 'category/amber'));
    }

    /* ── 3. A placeholder that fits ── */
    for (const t of S.findAll((n) => n.type === 'TEXT' && /magic of Spry/.test(n.characters))) {
      t.fontName = { family: 'Plus Jakarta Sans', style: 'Regular' };
      t.characters = 'Ask, or log an expense';
      log.push('composer placeholder shortened');
    }

    /* ── 4. A stray space before a full stop in the prose. The overview is composed of
       separate coloured runs inside an auto-layout with a 6px gap, so the sentence's
       final "." became its own run and inherited the gap — producing "₦9,000 ." Fixed by
       appending the stop to the run before it and removing the orphan. ── */
    const runs = S.findAll((n) => n.type === 'TEXT' && /^\s*\.\s*$/.test(n.characters));
    for (const orphan of runs) {
      const sibs = orphan.parent.children;
      const i = sibs.indexOf(orphan);
      const prev = sibs
        .slice(0, i)
        .reverse()
        .find((n) => n.type === 'TEXT');
      if (prev) {
        prev.characters = prev.characters.replace(/\s+$/, '') + '.';
        orphan.remove();
        log.push('merged orphan full stop into "' + prev.characters.slice(-14) + '"');
      }
    }

    /* Re-assert the frame height and keep the pinned chrome on the bottom edge. */
    S.resize(390, 844);
    const nav = S.children.find((c) => /BottomNav/.test(c.name));
    if (nav && nav.layoutPositioning === 'ABSOLUTE') nav.y = 844 - nav.height;

    let flow = S.paddingTop + S.paddingBottom;
    for (const c of S.children) if (c.layoutPositioning !== 'ABSOLUTE') flow += c.height;
    log.push(S.name.slice(0, 22) + ' flow ' + Math.round(flow) + '/844');
  }

  return JSON.stringify(log);
})();
