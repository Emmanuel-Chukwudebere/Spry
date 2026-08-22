(async () => {
  /* #75a — NudgeRow's `Kind` did not drive its icon.
     All 12 Figma variants show `twotone/warning-2`, because the glyph is an INSTANCE_SWAP
     property and warning-2 was its placeholder default. The result: a "new subscription"
     and a "monthly recap" both render a warning triangle. That is not a generic icon, it is
     a WRONG CLAIM — the row asserts something is wrong when nothing is. A wrong glyph is
     worse than no glyph, which is the rule already recorded for the salary/receipt case.

     The mapping is not invented here. `components/nav/nudge-row.tsx` already carries
     `KIND_ICON` and already documents that the Figma variants are placeholders. So Figma is
     being brought into line with a decision the code made — which is the right direction,
     because the code's map is the one that ships.

       budget_over        warning-2       38:32104   (already correct — left alone)
       budget_projection  chart           38:32536
       new_subscription   wallet-3        38:24429
       monthly_recap      document-text   38:29881
       debt_due           calendar        38:30638
       debt_overdue       warning-2       38:32104   (already correct — left alone)

     `debt_overdue` deliberately shares warning-2 with `budget_over`: an overdue debt IS a
     warning, and inventing a distinct glyph to avoid a repeat would be decoration. Two
     kinds may share a glyph; none may carry a false one.

     A SWAP DROPS OVERRIDES, so the bound stroke colour is read BEFORE and re-applied after.
     Twotone glyphs are STROKED, not filled — binding fills alone paints nothing, which cost
     a whole render pass earlier. The second tone is an `opacity: 0.4` on a group, so one
     stroke colour preserves the weight relationship for free. */
  const MAP = {
    budget_projection: '38:32536',
    new_subscription: '38:24429',
    monthly_recap: '38:29881',
    debt_due: '38:30638',
  };

  const V = {};
  for (const v of await figma.variables.getLocalVariablesAsync()) if (!V[v.name]) V[v.name] = v;

  const set = await figma.getNodeByIdAsync('292:4254');
  if (!set) return JSON.stringify(['NudgeRow 292:4254 MISSING']);

  const defs = set.componentPropertyDefinitions || {};
  const kIcon = Object.keys(defs).find((k) => k.startsWith('icon#'));
  const log = [`icon prop: ${kIcon}`, `${set.children.length} variant(s)`];

  const targets = {};
  for (const [kind, id] of Object.entries(MAP)) {
    const c = await figma.getNodeByIdAsync(id);
    if (!c || c.type !== 'COMPONENT') {
      log.push(`TARGET MISSING for ${kind}: ${id}`);
      continue;
    }
    targets[kind] = c;
  }

  let swapped = 0;
  const skipped = [];
  const failed = [];

  for (const variant of set.children) {
    const m = /Kind=([a-z_]+)/.exec(variant.name);
    const kind = m ? m[1] : null;
    if (!kind) {
      skipped.push(variant.name + ' (no Kind)');
      continue;
    }
    const target = targets[kind];
    if (!target) {
      skipped.push(`${variant.name} -> keeps warning-2`);
      continue;
    }

    /* The icon instance: a vuesax instance inside the badge. Identify it by being an
       INSTANCE whose main component lives in the icon library, not by position. */
    const candidates = variant.findAll((n) => n.type === 'INSTANCE' && /vuesax\//.test(n.name));
    if (!candidates.length) {
      failed.push(variant.name + ' (no vuesax instance)');
      continue;
    }
    const icon = candidates[0];

    /* Read the colour binding off any stroked descendant BEFORE swapping. */
    let token = null;
    for (const n of [icon, ...icon.findAll(() => true)]) {
      const id = n.boundVariables?.strokes?.[0]?.id || n.boundVariables?.fills?.[0]?.id;
      if (id) {
        const v = await figma.variables.getVariableByIdAsync(id);
        if (v) {
          token = v.name;
          break;
        }
      }
    }
    const size = { w: icon.width, h: icon.height };

    try {
      icon.swapComponent(target);
    } catch (e) {
      failed.push(`${variant.name}: ${e.message.slice(0, 60)}`);
      continue;
    }

    icon.resize(size.w, size.h);

    /* Re-apply the binding the swap discarded. Stroked FIRST — a twotone glyph reports
       `fills.length === 0` on every VECTOR, so a fill-only pass would silently paint
       nothing and report success. */
    if (token && V[token]) {
      let painted = 0;
      for (const n of [icon, ...icon.findAll(() => true)]) {
        if ('strokes' in n && Array.isArray(n.strokes) && n.strokes.length) {
          const a = JSON.parse(JSON.stringify(n.strokes));
          a[0] = figma.variables.setBoundVariableForPaint(a[0], 'color', V[token]);
          n.strokes = a;
          painted++;
        } else if ('fills' in n && Array.isArray(n.fills) && n.fills.length) {
          const a = JSON.parse(JSON.stringify(n.fills));
          a[0] = figma.variables.setBoundVariableForPaint(a[0], 'color', V[token]);
          n.fills = a;
          painted++;
        }
      }
      if (!painted) failed.push(`${variant.name}: swapped but painted 0 paths`);
    } else if (!token) {
      failed.push(`${variant.name}: swapped but no bound token found to restore`);
    }

    swapped++;
  }

  log.push(`swapped ${swapped}`);
  if (skipped.length) log.push('kept: ' + skipped.join(' | '));
  if (failed.length) log.push('PROBLEMS: ' + failed.join(' | '));

  /* Read every variant's glyph back. The only proof that a swap landed is the main
     component's name, not the absence of an exception. */
  const check = [];
  for (const variant of set.children) {
    const icon = variant.findAll((n) => n.type === 'INSTANCE' && /vuesax\//.test(n.name))[0];
    const mc = icon ? await icon.getMainComponentAsync() : null;
    const kind = (/Kind=([a-z_]+)/.exec(variant.name) || [])[1] || '?';
    const st = (/State=(\w+)/.exec(variant.name) || [])[1] || '?';
    check.push(`${kind}/${st}=${mc ? mc.name.replace('vuesax/twotone/', '') : 'NONE'}`);
  }
  log.push(check.join(' '));

  return JSON.stringify(log);
})();
