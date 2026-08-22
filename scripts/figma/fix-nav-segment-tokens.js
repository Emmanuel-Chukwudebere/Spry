(async () => {
  /* The contrast rebinds I did earlier were INSTANCE-level, and every screen I rebuilt
     afterwards recreated its nav and segmented control from the components — so the failures
     came straight back. `accent on surface-2 = 4.21:1` reappeared on Home the moment other
     screens were rebuilt.

     THE RULE: a token defect belongs to the COMPONENT. An instance override fixes one screen
     and guarantees the next build undoes it. This is the third time the same shape has bitten
     in this project (NudgeRow's glyphs, the composer placeholder, now these) — the fix always
     has to land where the value is authored, not where it is displayed.

       BottomNav       active tab label  accent    -> accent-text   (4.21 -> 5.50 on surface-2)
       SegmentedControl inactive labels  text-faint -> text-muted   (4.24 -> 7.62 on surface-3)

     The active/inactive hierarchy survives both changes: the nav's active tab is still the
     only coloured one, and the segmented control's active label is `text` on a white pill
     (18.5:1) against grey-on-grey — ink versus grey is still an obvious difference. */
  const all = await figma.variables.getLocalVariablesAsync();
  const light = (await figma.variables.getLocalVariableCollectionsAsync()).find(
    (c) => c.name === 'Semantic - Light',
  );
  const pick = (name) => all.find((v) => v.name === name && v.variableCollectionId === light.id);
  const accentText = pick('accent-text');
  const textMuted = pick('text-muted');
  if (!accentText || !textMuted) return JSON.stringify(['missing accent-text or text-muted']);

  const rebind = (n, v) => {
    if (!('fills' in n) || !Array.isArray(n.fills) || !n.fills.length) return false;
    const a = JSON.parse(JSON.stringify(n.fills));
    a[0] = figma.variables.setBoundVariableForPaint(a[0], 'color', v);
    n.fills = a;
    return true;
  };
  const tokenOf = async (n) => {
    const id = n.boundVariables?.fills?.[0]?.id;
    if (!id) return null;
    return (await figma.variables.getVariableByIdAsync(id))?.name || null;
  };

  const log = [];

  /* ── BottomNav ── */
  const nav = await figma.getNodeByIdAsync('274:4721');
  let navFixed = 0;
  if (nav) {
    for (const v of nav.type === 'COMPONENT_SET' ? nav.children : [nav]) {
      for (const t of v.findAll((n) => n.type === 'TEXT')) {
        if ((await tokenOf(t)) === 'accent' && rebind(t, accentText)) navFixed++;
      }
    }
  }
  log.push(`BottomNav: ${navFixed} label(s) accent -> accent-text`);

  /* ── SegmentedControl ── */
  const seg = await figma.getNodeByIdAsync('152:1342');
  let segFixed = 0;
  if (seg) {
    for (const v of seg.type === 'COMPONENT_SET' ? seg.children : [seg]) {
      for (const t of v.findAll((n) => n.type === 'TEXT')) {
        if ((await tokenOf(t)) === 'text-faint' && rebind(t, textMuted)) segFixed++;
      }
    }
  }
  log.push(`SegmentedControl: ${segFixed} label(s) text-faint -> text-muted`);

  /* Read back from the components, so this reports what a future instance will inherit
     rather than what this run intended. */
  const check = async (node, label) => {
    const seen = {};
    for (const v of node.type === 'COMPONENT_SET' ? node.children : [node]) {
      for (const t of v.findAll((n) => n.type === 'TEXT')) {
        const tk = (await tokenOf(t)) || 'UNBOUND';
        seen[tk] = (seen[tk] || 0) + 1;
      }
    }
    log.push(`${label} now: ${Object.entries(seen).map(([k, n]) => `${k}x${n}`).join(', ')}`);
  };
  if (nav) await check(nav, 'BottomNav');
  if (seg) await check(seg, 'SegmentedControl');

  return JSON.stringify(log);
})();
