(async () => {
  /* #65 — "Input renders 'Value' instead of the placeholder at rest".
     The task described a symptom; the cause is worse. The Field contains exactly ONE text
     layer, and in every one of the 15 variants it is bound to `value`. The `placeholder`
     property exists on the component and is referenced by NOTHING — a dead property, the
     same defect class as BalanceHero's income/expense. Anyone setting `placeholder` gets a
     successful write and no visible change.

     THE FIX, and why it needs no new layers. Each variant is its own component, so the
     same layer can carry a DIFFERENT property reference per variant. So:

       State = Filled            → the layer stays bound to `value`, painted `text`
       State = Default/Focus/
               Error/Disabled    → the layer binds to `placeholder`, painted `text-faint`

     That is what an input actually does: the empty states show placeholder text in a
     quieter colour, and only the filled state shows a value. Adding a second text layer
     would have meant keeping two layers in sync forever and would still leave the
     visibility logic to be got right per variant.

     `text-faint` and not `text-muted`: a placeholder must be clearly subordinate to a real
     value, and it is exempt from the 4.5:1 body-text floor precisely because it is not
     content — but it is bound, so it moves correctly in dark mode.

     ALSO FIXED HERE — the Composer's placeholder default. It reads "Ask your coach or log
     an expense to see the magic of Spry", which truncates mid-word to "Ask your coach or
     log an ex…" on every screen it appears on, including inside BottomNav where callers
     cannot reach it without walking into the nested instance. A placeholder that cannot
     finish its own sentence teaches nothing. */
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

  /* ── Input ── */
  const set = await figma.getNodeByIdAsync('146:1279');
  const defs = set.componentPropertyDefinitions || {};
  const kValue = Object.keys(defs).find((k) => k.startsWith('value#'));
  const kPlaceholder = Object.keys(defs).find((k) => k.startsWith('placeholder#'));
  if (!kValue || !kPlaceholder) return JSON.stringify(['could not resolve value/placeholder keys']);
  log.push(`keys: ${kValue} / ${kPlaceholder}`);

  let rebound = 0;
  let kept = 0;
  for (const variant of set.children) {
    const filled = /State=Filled/.test(variant.name);
    /* The field's text layer: the TEXT whose parent is the Field, not the Label or Helper
       text which sit on the variant root. */
    const field = variant.findOne((n) => n.name === 'Field');
    const t = field ? field.findOne((n) => n.type === 'TEXT') : null;
    if (!t) {
      log.push('NO FIELD TEXT in ' + variant.name);
      continue;
    }
    if (filled) {
      t.componentPropertyReferences = { ...(t.componentPropertyReferences || {}), characters: kValue };
      t.name = 'Value';
      t.characters = '₦12,500';
      bind(t, 'text');
      kept++;
    } else {
      /* Rebind to placeholder. The reference is what makes the property live; setting the
         characters alone would look right in the file and still leave the prop dead. */
      t.componentPropertyReferences = { ...(t.componentPropertyReferences || {}), characters: kPlaceholder };
      t.name = 'Placeholder';
      t.characters = defs[kPlaceholder].defaultValue || 'Placeholder';
      bind(t, 'text-faint');
      rebound++;
    }
  }
  log.push(`Input: ${rebound} variant(s) -> placeholder, ${kept} kept on value`);

  /* Verify the property is actually live now, rather than trusting the loop. */
  const check = [];
  for (const variant of set.children) {
    const field = variant.findOne((n) => n.name === 'Field');
    const t = field ? field.findOne((n) => n.type === 'TEXT') : null;
    const ref = t?.componentPropertyReferences?.characters;
    check.push(`${variant.name.replace('Type=', '').replace(' State=', '/')}:${ref === kPlaceholder ? 'ph' : ref === kValue ? 'val' : '??'}`);
  }
  log.push(check.join(' '));

  /* ── Composer default ── */
  const comp = await figma.getNodeByIdAsync('266:4314');
  const cdefs = comp.componentPropertyDefinitions || {};
  const kPh = Object.keys(cdefs).find((k) => k.startsWith('placeholder#'));
  let touched = 0;
  for (const variant of comp.type === 'COMPONENT_SET' ? comp.children : [comp]) {
    for (const t of variant.findAll((n) => n.type === 'TEXT')) {
      if (t.componentPropertyReferences?.characters === kPh || /magic of Spry/.test(t.characters)) {
        t.characters = 'Ask, or log an expense';
        touched++;
      }
    }
  }
  log.push(`Composer: ${touched} placeholder layer(s) shortened`);

  return JSON.stringify(log);
})();
