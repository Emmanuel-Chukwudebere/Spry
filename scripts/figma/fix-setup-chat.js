(async () => {
  /* Three defects the gate caught on the chat-style setup screens.

     1. INTER IN THE COACH BUBBLES, with AUTO line-height.
        Setting MessageBubble's `body` TEXT property replaces the layer's characters
        and the new run comes back on Inter with AUTO leading — the component's own
        font binding does not survive a property write through the API. That is
        SLOP.md's "generic type" arriving uninvited, in the most-repeated text on the
        screen, and AUTO leading is the input to an unclosable Figma↔CSS diff
        (TEXT-GEOMETRY.md). Neither is visible in a render.

        Fix: after every setProperties, re-assign fontName and set an explicit pixel
        line-height. This has to happen LAST, since any further property write would
        reset it again.

     2. UNBOUND ICON FILLS. INSTANCE_SWAP brings the glyph's own raw paints, not
        tokens — so every swapped chip icon arrives unbound. Recurs on every screen
        that swaps icons.

     3. DEFAULT COPY on setup 3's TxnRow: the nested AmountText and CategoryChip keep
        their own defaults ("25,000", "Category"), because properties on nested
        instances are not reachable from the outer instance. The whole point of that
        screen is that THIS alert became THAT record, so the figure must match. */
  for (const s of ['Regular', 'Medium', 'SemiBold', 'Bold']) {
    await figma.loadFontAsync({ family: 'Plus Jakarta Sans', style: s });
  }

  const V = {};
  for (const v of await figma.variables.getLocalVariablesAsync()) if (!V[v.name]) V[v.name] = v;

  const ids = ['440:9697', '440:9959', '440:10166'];
  const log = [];

  for (const id of ids) {
    const S = await figma.getNodeByIdAsync(id);
    if (!S) { log.push(id + ': MISSING'); continue; }
    let fixedFont = 0, boundFills = 0;

    /* --- 1. Repair every text node inside a bubble --- */
    for (const inst of S.findAll((n) => n.type === 'INSTANCE' && /^Bubble \//.test(n.name))) {
      for (const txt of inst.findAll((n) => n.type === 'TEXT')) {
        if (txt.fontName.family !== 'Plus Jakarta Sans') {
          txt.fontName = { family: 'Plus Jakarta Sans', style: 'Regular' };
          fixedFont++;
        }
        if (txt.lineHeight.unit === 'AUTO') {
          /* 17px body → 25px leading, matching the DS's body-lg step. */
          txt.lineHeight = { value: 25, unit: 'PIXELS' };
        }
      }
    }

    /* --- 2. Bind swapped-icon fills --- */
    for (const inst of S.findAll((n) => n.type === 'INSTANCE' && /vuesax/.test(n.name))) {
      /* A glyph inside a SELECTED chip sits on accent, so it needs on-accent. */
      let onAccent = false;
      let p = inst.parent;
      while (p && p.id !== S.id) {
        if (/Selected=true/.test(p.name || '')) { onAccent = true; break; }
        p = p.parent;
      }
      for (const n of [inst, ...inst.findAll(() => true)]) {
        if (!('fills' in n) || !Array.isArray(n.fills) || !n.fills.length) continue;
        if (n.fills[0].type !== 'SOLID') continue;
        const bv = n.boundVariables && n.boundVariables.fills;
        if (bv && bv.length) continue;
        const f = JSON.parse(JSON.stringify(n.fills));
        f[0] = figma.variables.setBoundVariableForPaint(
          f[0],
          'color',
          V[onAccent ? 'on-accent' : 'text'],
        );
        n.fills = f;
        boundFills++;
      }
    }

    log.push(id + ': fonts ' + fixedFont + ', fills ' + boundFills);
  }

  /* --- 3. Setup 3's TxnRow must carry the alert's OWN figure --- */
  const C = await figma.getNodeByIdAsync('440:10166');
  if (C) {
    const row = C.findOne((n) => n.name === 'SortedTxn');
    if (row) {
      const amount = row.findOne((n) => n.type === 'INSTANCE' && n.name === 'AmountText');
      if (amount) {
        const defs = amount.mainComponent.parent.componentPropertyDefinitions;
        const k = (p) => Object.keys(defs).find((x) => x.startsWith(p));
        amount.setProperties({
          [k('amount')]: '4,200',
          [k('currency')]: '₦',
          [k('showSign')]: true,
          [k('showIcon')]: true,
        });
        log.push('amount -> ₦4,200');
      }
      const cat = row.findOne((n) => n.type === 'INSTANCE' && n.name === 'CategoryChip');
      if (cat) {
        const defs = cat.mainComponent.parent.componentPropertyDefinitions;
        const k = (p) => Object.keys(defs).find((x) => x.startsWith(p));
        cat.setProperties({
          [k('name')]: 'Transport',
          /* receive-square-2 reads as a trip better than the default shopping-bag,
             and is in both the Figma twotone set and icon.tsx's allowlist. */
          [k('icon')]: '38:25957',
        });
        log.push('category -> Transport');
      }
    }
  }

  return JSON.stringify(log);
})();
