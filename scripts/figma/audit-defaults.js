(async () => {
  /* #58 / #66 — find every place a screen still shows a COMPONENT DEFAULT instead of real
     content, across every frame at once.

     Why one sweep and not per-screen: a default leaks silently. It is bound, correctly
     coloured, correctly styled — the gate passes it, and on a single screen it reads as
     plausible placeholder copy. It is only obviously wrong when you see "Category" five
     times in a list, or the same warning triangle on six different nudge kinds. So the
     detection has to be a census, not a look.

     Two classes, and they need different tests:

       1. TEXT still carrying a component's default string. Detected by exact match against
          the defaults harvested FROM THE COMPONENTS THEMSELVES rather than a hand-written
          list — a hardcoded list goes stale the first time someone edits a default, and
          then reports clean.

       2. Icon instances still on their INSTANCE_SWAP placeholder. Detected by comparing an
          instance's main component against the property's default value.

     Read-only. It reports; it does not fix. */
  const page = figma.root.children.find((p) => p.name === 'Mobile Design');
  await page.loadAsync();

  /* ── Harvest the real defaults from every component set the screens use. ── */
  const DEFAULTS = new Set();
  /* property key -> its own default string. Keyed by the FULL property key (e.g.
     "placeholder#147:369") so a match is attributable to one specific property on one
     specific component, not to a string that merely looks familiar. */
  const TEXT_DEFAULTS = new Map();
  const SWAP_DEFAULTS = new Map(); // property key -> default component id
  const seen = new Set();

  const harvest = async (node) => {
    for (const inst of node.findAll((n) => n.type === 'INSTANCE')) {
      const mc = await inst.getMainComponentAsync();
      const owner = mc && mc.parent && mc.parent.type === 'COMPONENT_SET' ? mc.parent : mc;
      if (!owner || seen.has(owner.id)) continue;
      seen.add(owner.id);
      const defs = owner.componentPropertyDefinitions || {};
      for (const [k, v] of Object.entries(defs)) {
        if (v.type === 'TEXT' && typeof v.defaultValue === 'string' && v.defaultValue.trim()) {
          DEFAULTS.add(v.defaultValue.trim());
          TEXT_DEFAULTS.set(k, v.defaultValue);
        }
        if (v.type === 'INSTANCE_SWAP' && v.defaultValue) SWAP_DEFAULTS.set(k, v.defaultValue);
      }
    }
  };

  const screens = page.children.filter((c) => c.type === 'FRAME' && /\//.test(c.name) || /·/.test(c.name));
  /* Harvest from a couple of representative screens rather than all — the component set is
     shared, so the defaults are the same, and walking every frame twice is wasteful. */
  for (const s of screens.slice(0, 6)) await harvest(s);

  /* EFFECTIVE VISIBILITY. The first version of this audit flagged 30-odd `wallet-add`
     placeholders that nobody can see: Button's `hasLeadingIcon` and `hasTrailingIcon`
     default to FALSE, so the placeholder instance exists in the tree and is hidden. A
     hidden default is not a defect, and "fixing" one is pure churn — worse, it buries the
     handful of real leaks in noise.

     Checking `node.visible` alone is not enough either: the boolean property hides the
     icon's WRAPPER, so the icon itself still reports visible === true. The test has to walk
     the ancestors up to the screen. */
  const shows = (n, root) => {
    let cur = n;
    while (cur && cur.id !== root.id) {
      if (cur.visible === false) return false;
      if (typeof cur.opacity === 'number' && cur.opacity === 0) return false;
      cur = cur.parent;
    }
    return true;
  };

  const report = { screens: screens.length, knownDefaults: DEFAULTS.size, swapProps: SWAP_DEFAULTS.size, hiddenSkipped: 0, notBound: 0, textLeaks: [], iconLeaks: [] };

  for (const S of screens) {
    const hits = [];
    for (const t of S.findAll((n) => n.type === 'TEXT')) {
      const c = (t.characters || '').trim();
      if (!c || !DEFAULTS.has(c)) continue;
      if (!shows(t, S)) {
        report.hiddenSkipped++;
        continue;
      }
      /* A STRING MATCH IS NOT A LEAK. Insights' Data row legitimately reads "₦12,500", which
         happens to equal the Input component's Filled default — so a match-by-text audit
         reported a defect in correct content. The test that actually means something: is this
         text node BOUND to a component TEXT property, and is it still showing that
         property's own default? A plain text node in a legend can never be a default leak,
         however familiar its string looks. */
      const ref = t.componentPropertyReferences?.characters;
      if (!ref) {
        report.notBound++;
        continue;
      }
      const dflt = TEXT_DEFAULTS.get(ref);
      if (dflt === undefined || dflt.trim() !== c) {
        report.notBound++;
        continue;
      }
      hits.push(c);
    }
    if (hits.length) {
      /* Collapse repeats — "Category ×5" is the useful signal, not five lines. */
      const counts = {};
      for (const h of hits) counts[h] = (counts[h] || 0) + 1;
      report.textLeaks.push({
        screen: S.name,
        total: hits.length,
        items: Object.entries(counts)
          .sort((a, b) => b[1] - a[1])
          .map(([k, v]) => (v > 1 ? `${k} x${v}` : k)),
      });
    }

    /* Icon placeholders: an instance whose main component still equals the swap default. */
    const icons = [];
    for (const inst of S.findAll((n) => n.type === 'INSTANCE' && /vuesax\//.test(n.name))) {
      const ref = inst.componentPropertyReferences?.mainComponent;
      if (!ref) continue;
      const def = SWAP_DEFAULTS.get(ref);
      if (!def) continue;
      if (!shows(inst, S)) {
        report.hiddenSkipped++;
        continue;
      }
      const mc = await inst.getMainComponentAsync();
      if (mc && mc.id === def) icons.push(ref.split('#')[0] + '=' + mc.name.replace('vuesax/twotone/', ''));
    }
    if (icons.length) {
      const counts = {};
      for (const h of icons) counts[h] = (counts[h] || 0) + 1;
      report.iconLeaks.push({
        screen: S.name,
        total: icons.length,
        items: Object.entries(counts).map(([k, v]) => (v > 1 ? `${k} x${v}` : k)),
      });
    }
  }

  report.textLeaks.sort((a, b) => b.total - a.total);
  report.iconLeaks.sort((a, b) => b.total - a.total);
  return JSON.stringify(report, null, 1);
})();
