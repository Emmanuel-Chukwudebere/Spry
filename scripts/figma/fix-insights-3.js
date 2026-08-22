(async () => {
  /* The EMPTY frame only. Rendering it surfaced two defects the populated frame does not
     have — a reminder that an empty state is a different design, not the same one minus
     data.

     ── 1. `₦0` IN THE RING READS AS `₦O` ──
     Syne ExtraBold's zero at 21px is a near-solid oval, so "SPENT ₦0" renders as a naira
     sign beside a blob. This is the SAME defect fixed in the Health legend row in round
     one, in a place I did not think to re-check — proof that the "audit every ₦ before a
     digit" task is about the whole file, not one row.

     The fix is the same and it is not just typographic: an em-dash is MORE HONEST than
     ₦0. In a month with no data the fact is "nothing here", which is not the same claim as
     "you spent zero naira". The headline already says "Nothing to analyse yet", so the
     figure should agree with it rather than assert a total.

     The ₦ goes too. "₦—" is a currency symbol attached to no amount; the em-dash alone
     says there is no figure.

     ── 2. A 230px VOID ABOVE THE NAV ──
     Flow is 614 of 844, and all of it is stacked at the top, so the screen ends with a
     third of itself blank. Empty states are where a layout looks unfinished fastest.
     The block is optically centred in the space between the month scrub and the pinned
     nav, with a deliberate slight upward bias — dead-centre reads as floating, and text
     wants to sit a little above the optical middle. */
  for (const s of ['Regular', 'Medium', 'SemiBold', 'Bold']) {
    await figma.loadFontAsync({ family: 'Plus Jakarta Sans', style: s });
  }

  const V = {};
  for (const v of await figma.variables.getLocalVariablesAsync()) if (!V[v.name]) V[v.name] = v;
  const bind = (n, token) => {
    const v = V[token];
    if (!v || !('fills' in n)) return false;
    const a = JSON.parse(JSON.stringify(n.fills));
    if (!a.length) a.push({ type: 'SOLID', color: { r: 0, g: 0, b: 0 } });
    a[0] = figma.variables.setBoundVariableForPaint(a[0], 'color', v);
    n.fills = a;
    return true;
  };

  const log = [];
  const S = await figma.getNodeByIdAsync('468:12262');
  if (!S) return JSON.stringify(['468:12262 MISSING']);

  /* ── 1. The figure becomes an em-dash.

     Target `CentreTotal` and its TEXT descendants, NOT a group called "Figure". In this
     frame the figure's container is named **"Frame"** — Figma's unnamed default — so
     `findOne(n => n.name === 'Figure')` returned null and both earlier attempts silently
     skipped this fix while reporting success on everything else. The populated frame has
     the same group properly named, which is exactly why the discrepancy was invisible.

     Renamed below: an unnamed layer also breaks the project's own "name every layer"
     rule, and this is what an unnamed layer costs. */
  const fig = S.findOne((n) => n.name === 'CentreTotal');
  if (fig) {
    for (const f of fig.findAll((n) => n.type === 'FRAME' && n.name === 'Frame')) {
      f.name = 'Figure';
      log.push('renamed unnamed "Frame" -> "Figure"');
    }
    const texts = fig.findAll((n) => n.type === 'TEXT' && n.characters !== 'SPENT');
    const naira = texts.find((t) => t.characters === '₦');
    const digits = texts.find((t) => t.characters !== '₦');
    if (digits) {
      digits.fontName = { family: 'Plus Jakarta Sans', style: 'Regular' };
      digits.fontSize = 28;
      digits.characters = '—';
      bind(digits, 'text-faint');
      log.push('empty figure -> em-dash');
    }
    if (naira) {
      naira.remove();
      log.push('naira symbol removed (no amount to qualify)');
    }
    /* Re-centre from the parent, never from a remembered number — the exact mistake the
       populated frame shipped with. */
    const ct = S.findOne((n) => n.name === 'CentreTotal');
    if (ct?.parent) {
      ct.x = Math.round((ct.parent.width - ct.width) / 2);
      ct.y = Math.round((ct.parent.height - ct.height) / 2);
      log.push(`centre block -> ${ct.x},${ct.y} (w ${Math.round(ct.width)})`);
    }
  }

  /* ── 2. Balance the column.

     This screen frame is `layoutMode: NONE` — children sit at explicit x/y, NOT in an
     auto-layout stack. My first attempt inserted a spacer frame, which is meaningless
     here: it threw on `layoutSizingHorizontal` ("node must be an auto-layout frame or a
     child of an auto-layout frame") and left a stray 46px frame at y=0 behind. Removed
     below. Check the layout mode before reaching for a layout technique.

     So the block is MOVED. Measure the real gap: everything between the month scrub and
     the pinned chrome is free space, and the ring + copy are positioned inside it. ── */
  for (const c of [...S.children]) {
    if (c.name === 'EmptySpacer') {
      c.remove();
      log.push('removed stray EmptySpacer from the failed first attempt');
    }
  }

  const nav = S.children.find((c) => /BottomNav/.test(c.name));
  const scrub = S.children.find((c) => /MonthScrub/.test(c.name));
  const block = S.children.filter((c) => /DonutWrap|EmptyCopy/.test(c.name));

  if (nav && scrub && block.length) {
    const top = Math.min(...block.map((c) => c.y));
    const bottom = Math.max(...block.map((c) => c.y + c.height));
    const blockH = bottom - top;
    const freeTop = scrub.y + scrub.height;
    const freeH = nav.y - freeTop;
    /* 0.42 rather than 0.5: dead-centre reads as floating, and a text block wants to sit
       a little above the optical middle. */
    const wantTop = Math.round(freeTop + (freeH - blockH) * 0.42);
    const shift = wantTop - top;
    for (const c of block) c.y += shift;
    log.push(
      `block ${Math.round(blockH)}px in ${Math.round(freeH)}px free: y ${Math.round(top)} -> ${wantTop} (shift ${shift})`,
    );
    log.push(`gap above ${wantTop - freeTop}, gap below ${Math.round(nav.y - (bottom + shift))}`);
  }

  S.resize(390, 844);
  if (nav && nav.layoutPositioning === 'ABSOLUTE') nav.y = 844 - nav.height;
  log.push('figure now: ' + S.findAll((n) => n.type === 'TEXT').filter((t) => /^[—₦]|^\d/.test(t.characters)).map((t) => t.characters).join(' '));

  return JSON.stringify(log);
})();
