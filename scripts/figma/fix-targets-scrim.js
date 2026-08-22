(async () => {
  /* Three remaining real gate failures, fixed at the source rather than per screen.

     ── 1. SUB-24px TAP TARGETS (WCAG 2.5.8, binding — not the 44px HIG recommendation) ──
       ChatTopBar's `Back`   20x40  → fails on WIDTH. 2.5.8 is a minimum on BOTH dimensions.
       PaywallSheet's `Close` 18x18 → fails on both.

     Fixed on the COMPONENTS, so every instance inherits it — patching the two Coach frames
     and the Paywall frame would leave the next screen to rediscover the same defect.

     The ICON stays its original size and only the TARGET grows. A 44px arrow would be a
     different design; a 20px arrow inside a 44px hit area is the same design that can
     actually be tapped. This is the "10px of hit padding" idea, made explicit.

     ── 2. THE SCRIMS ARE HARDCODED BLACK ──
     I added them, and they violate the file's own rule that no colour is a literal. There
     was no scrim token to bind to, so one is created rather than reaching for `text` (which
     would make a dimming layer semantically "text-coloured" and break the moment ink is
     retuned). The OPACITY stays on the paint: a scrim's colour and its strength are separate
     decisions, and baking 40% into the token would stop a heavier modal from using it.

     ── 3. `Category` STILL SHOWS ON Onboarding 4 ──
     Bound to `name#222:60` and never set. Note this is the one my own audit-defaults.js
     MISSED: its stricter binding test cut a false positive on Insights and, on this node,
     the CategoryChip is reached through a nested instance whose property never got written,
     so the text still equals the default and SHOULD have been reported. The gate's blunter
     regex caught it. Both checks earn their place — the strict one for attribution, the
     blunt one for coverage. */
  const hexToRgb = (h) => ({
    r: parseInt(h.slice(1, 3), 16) / 255,
    g: parseInt(h.slice(3, 5), 16) / 255,
    b: parseInt(h.slice(5, 7), 16) / 255,
  });
  const log = [];

  /* ── 1. Targets ── */
  const grow = (node, w, h, label) => {
    const before = `${Math.round(node.width)}x${Math.round(node.height)}`;
    /* An auto-layout frame ignores resize() unless its sizing is FIXED on that axis. */
    try {
      if (node.layoutMode && node.layoutMode !== 'NONE') {
        node.primaryAxisSizingMode = 'FIXED';
        node.counterAxisSizingMode = 'FIXED';
      }
      if ('layoutSizingHorizontal' in node && node.parent?.layoutMode && node.parent.layoutMode !== 'NONE') {
        node.layoutSizingHorizontal = 'FIXED';
        node.layoutSizingVertical = 'FIXED';
      }
      node.resize(w, h);
      /* Centre the glyph in the enlarged target rather than leaving it pinned to a corner. */
      if (node.layoutMode && node.layoutMode !== 'NONE') {
        node.primaryAxisAlignItems = 'CENTER';
        node.counterAxisAlignItems = 'CENTER';
      }
      log.push(`${label}: ${before} -> ${Math.round(node.width)}x${Math.round(node.height)}`);
      return true;
    } catch (e) {
      log.push(`${label}: resize FAILED ${e.message.slice(0, 50)}`);
      return false;
    }
  };

  const topbar = await figma.getNodeByIdAsync('417:6587');
  if (topbar) {
    for (const v of topbar.type === 'COMPONENT_SET' ? topbar.children : [topbar]) {
      const back = v.findOne((n) => n.name === 'Back');
      if (back) grow(back, 44, 44, `ChatTopBar/${v.name}/Back`);
    }
  }

  const paywall = await figma.getNodeByIdAsync('323:3925');
  if (paywall) {
    for (const v of paywall.type === 'COMPONENT_SET' ? paywall.children : [paywall]) {
      const close = v.findOne((n) => n.name === 'Close');
      if (close) grow(close, 44, 44, `PaywallSheet/Close`);
    }
  }

  /* ── 2. Scrim token, in BOTH semantic collections (they are separate collections here,
     each with one mode — not one collection with two modes). ── */
  const colls = await figma.variables.getLocalVariableCollectionsAsync();
  const all = await figma.variables.getLocalVariablesAsync();
  const scrimVars = {};
  for (const cname of ['Semantic - Light', 'Semantic - Dark']) {
    const coll = colls.find((c) => c.name === cname);
    if (!coll) continue;
    let v = all.find((x) => x.name === 'scrim' && x.variableCollectionId === coll.id);
    if (!v) {
      v = figma.variables.createVariable('scrim', coll, 'COLOR');
      log.push(`created scrim in ${cname}`);
    }
    /* Near-black in both themes. A scrim's job is to remove the layer behind from
       consideration, and that reads the same in light and dark. */
    for (const m of coll.modes) v.setValueForMode(m.modeId, hexToRgb('#0a0a0b'));
    scrimVars[cname] = v;
  }
  const scrimLight = scrimVars['Semantic - Light'];

  const page = figma.root.children.find((p) => p.name === 'Mobile Design');
  await page.loadAsync();
  let bound = 0;
  for (const S of page.children) {
    if (S.type !== 'FRAME') continue;
    for (const n of S.findAll((x) => x.name === 'Scrim')) {
      if (!scrimLight || !('fills' in n) || !n.fills.length) continue;
      const a = JSON.parse(JSON.stringify(n.fills));
      const keepOpacity = a[0].opacity === undefined ? 1 : a[0].opacity;
      a[0] = figma.variables.setBoundVariableForPaint(a[0], 'color', scrimLight);
      a[0].opacity = keepOpacity;
      n.fills = a;
      bound++;
    }
  }
  log.push(`bound ${bound} scrim(s) to the token, opacity preserved`);

  /* ── 3. Onboarding 4's Category ── */
  for (const S of page.children) {
    if (!/^Onboarding \/ 4/.test(S.name)) continue;
    for (const chip of S.findAll((n) => n.type === 'INSTANCE' && /CategoryChip/i.test(n.name))) {
      const defs = chip.mainComponent?.parent?.componentPropertyDefinitions
        || chip.mainComponent?.componentPropertyDefinitions || {};
      const k = Object.keys(defs).find((x) => x.startsWith('name'));
      if (!k) continue;
      const t = chip.findOne((n) => n.type === 'TEXT');
      const was = t ? { f: t.fontName, lh: t.lineHeight } : null;
      try {
        /* "Transport" — this screen's first capture is the seeded Uber ride, so the category
           has to agree with the transaction beside it. A plausible-but-wrong category would
           be the same class of defect as a wrong glyph. */
        chip.setProperties({ [k]: 'Transport' });
        if (t && was) {
          if (t.fontName.family === 'Inter' || t.hasMissingFont) {
            await figma.loadFontAsync({ family: 'Plus Jakarta Sans', style: was.f.style });
            t.fontName = { family: 'Plus Jakarta Sans', style: was.f.style };
          }
          if (t.lineHeight.unit === 'AUTO' && was.lh.unit !== 'AUTO') t.lineHeight = was.lh;
        }
        log.push(`${S.name.slice(0, 22)}: chip -> Transport`);
      } catch (e) {
        log.push(`${S.name.slice(0, 22)}: chip FAILED ${e.message.slice(0, 40)}`);
      }
    }
  }

  return JSON.stringify(log);
})();
