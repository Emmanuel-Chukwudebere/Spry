(async () => {
  /* #69's FIGMA half, which I closed too early. I claimed the only live Syne ₦ was the empty
     Insights ring. Rendering Home found two more, and the 40px one is the app's most prominent
     figure:
       DataChip  "₦42,300"  Syne ExtraBold 22
       BalanceHero "₦482,050" Syne ExtraBold 40   <- bars visibly overrunning the 4
     The GoalCard amounts are Plus Jakarta and were fine; the apparent bars there were the
     anti-aliasing artefact already recorded.

     ── A BETTER FIX THAN THE ONE I USED ON INSIGHTS ──
     On Insights I split the figure into TWO text nodes in a horizontal auto-layout (₦ in Plus
     Jakarta, digits in Syne). That works but adds a frame and two nodes per figure, and every
     one of them has to be kept aligned forever.

     Figma supports MIXED FONTS INSIDE ONE TEXT NODE — `setRangeFontName` / `setRangeFontSize`.
     So the symbol can be reset in place: one node, one layer, no new structure, and the fix
     travels with the text. This is the approach to use from here on.

     The ₦ also drops to 72% of the figure's size, matching the ratio arrived at on Insights
     (15px symbol against a 21px figure). A currency mark set at the full weight and size of a
     display figure competes with it; smaller reads as an affix, which is what it is.

     ── AND: category chip labels were bound to `blue/900` ──
     A PRIMITIVE, not a semantic token — the never-list says every colour comes from the
     semantic layer, and a primitive binding silently opts out of theming. It is also just
     wrong: the code component (`category-chip.tsx`) puts the glyph in the category hue and the
     NAME in `text`. Navy-blue category names on Home were the visible symptom of the binding
     error, and they made every chip look like a link. */
  const FIG_FONTS = [
    { family: 'Plus Jakarta Sans', style: 'Bold' },
    { family: 'Plus Jakarta Sans', style: 'SemiBold' },
    { family: 'Plus Jakarta Sans', style: 'Medium' },
    { family: 'Plus Jakarta Sans', style: 'Regular' },
    { family: 'Syne', style: 'ExtraBold' },
    { family: 'Syne', style: 'Bold' },
  ];
  for (const f of FIG_FONTS) await figma.loadFontAsync(f);

  const log = [];
  const page = figma.root.children.find((p) => p.name === 'Mobile Design');
  await page.loadAsync();

  /* Weight pairing: Syne ExtraBold sits next to Plus Jakarta Bold, which is the closest
     apparent weight; anything lighter makes the symbol look detached from its figure. */
  const PAIR = { ExtraBold: 'Bold', Bold: 'SemiBold', SemiBold: 'SemiBold', Medium: 'Medium', Regular: 'Regular' };

  let fixed = 0;
  const touched = [];
  const targets = [...page.children];
  /* Include the Style Guide so the components themselves are fixed, not just the screens —
     otherwise the next instance re-imports the defect. */
  const sg = figma.root.children.find((p) => p.name === 'Style Guide');
  if (sg) {
    await sg.loadAsync();
    targets.push(...sg.children);
  }

  for (const root of targets) {
    if (!('findAll' in root)) continue;
    for (const t of root.findAll((n) => n.type === 'TEXT')) {
      const c = t.characters || '';
      const at = c.indexOf('₦');
      if (at === -1) continue;
      /* Only Syne runs are broken. A Plus Jakarta ₦ is correct and must be left alone. */
      const fn = t.fontName;
      if (fn === figma.mixed) {
        /* Already mixed — check whether the symbol itself is still Syne. */
        const symFont = t.getRangeFontName(at, at + 1);
        if (symFont === figma.mixed || symFont.family !== 'Syne') continue;
      } else if (fn.family !== 'Syne') {
        continue;
      }

      const style = fn === figma.mixed ? t.getRangeFontName(at, at + 1).style : fn.style;
      const size = fn === figma.mixed ? t.getRangeFontSize(at, at + 1) : t.fontSize;
      const target = { family: 'Plus Jakarta Sans', style: PAIR[style] || 'Bold' };
      try {
        t.setRangeFontName(at, at + 1, target);
        t.setRangeFontSize(at, at + 1, Math.round(size * 0.72));
        fixed++;
        touched.push(`${root.name.slice(0, 18)} | ${c.slice(0, 12)} ${style}@${Math.round(size)} -> ₦ ${target.style}@${Math.round(size * 0.72)}`);
      } catch (e) {
        touched.push(`FAILED ${c.slice(0, 12)}: ${e.message.slice(0, 50)}`);
      }
    }
  }
  log.push(`naira split in place: ${fixed}`);
  log.push(...touched.slice(0, 12));

  /* ── CategoryChip label -> `text` ── */
  const colls = await figma.variables.getLocalVariableCollectionsAsync();
  const light = colls.find((c) => c.name === 'Semantic - Light');
  const all = await figma.variables.getLocalVariablesAsync();
  const textVar = all.find((v) => v.name === 'text' && v.variableCollectionId === light.id);
  const chip = await figma.getNodeByIdAsync('222:2433');
  let chipFixed = 0;
  if (chip && textVar) {
    for (const v of chip.type === 'COMPONENT_SET' ? chip.children : [chip]) {
      for (const t of v.findAll((n) => n.type === 'TEXT')) {
        const id = t.boundVariables?.fills?.[0]?.id;
        const name = id ? (await figma.variables.getVariableByIdAsync(id))?.name : null;
        /* Rebind anything on a PRIMITIVE (a name containing "/" that is not a semantic
           category alias) or unbound. `category/*` is a legitimate semantic alias and stays. */
        if (!name || (/\//.test(name) && !/^category\//.test(name))) {
          const a = JSON.parse(JSON.stringify(t.fills));
          if (a.length) {
            a[0] = figma.variables.setBoundVariableForPaint(a[0], 'color', textVar);
            t.fills = a;
            chipFixed++;
          }
        }
      }
    }
  }
  log.push(`CategoryChip: ${chipFixed} label(s) -> text`);

  return JSON.stringify(log);
})();
