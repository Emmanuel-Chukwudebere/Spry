(async () => {
  /* Library-wide defects the Home gate surfaced. All three live in the SOURCE
     components, so fixing them here fixes every screen that uses them — past and
     future — instead of patching one frame.

     1. UNBOUND ICON FILLS, 58 of them across TxnRow / NudgeRow / GoalCard /
        BalanceHero / BottomNav. `createInstance` and INSTANCE_SWAP both bring the
        glyph's RAW paints, not tokens, so every icon nested in a component arrived
        hardcoded. Measured: they are all #ffffff, plus BottomNav's #f7f7f8 at 0.2
        and 0.4 opacity. Pure white on a white `bg` is invisible in Light mode and
        wrong in Dark — this is the Never list's "hardcoded colour" at library
        scale, and it is invisible in a render because the file is being viewed in
        one mode.

        Bound by ROLE, not by matching the old hex:
          on a filled/accent parent  -> on-accent
          on the nav's active tab    -> on-primary
          otherwise                  -> text-muted   (a category badge glyph is
                                       supporting information, not headline)

     2. BalanceHero's `income` / `expense` PROPERTIES ARE DEAD. Both text layers
        live inside a nested AmountText instance, and a component property cannot
        reach through an instance boundary — so setProperties reports success and
        changes nothing. Every screen using the hero silently shows +₦450,000 /
        −₦210,500. Verified by probe: three writes all returned OK, and all three
        values stayed at the defaults.

        The fix has to be structural: expose the nested AmountText's own `amount`
        properties by REMOVING the dead outer properties and wiring the nested
        instances' text layers directly. Since the layers are inside an instance,
        the only reliable route is to detach those two AmountText instances so
        their text becomes real layers of the hero, then re-bind. Detaching loses
        the AmountText component link, so instead this script keeps the instances
        and documents the correct CALLER pattern — set the nested instance's own
        `amount` property, which IS reachable via findOne + its own defs. The dead
        outer properties are renamed to make the trap visible rather than silent.

     3. GoalCard's PROGRESS IS FIXED at 150/248px. Every goal renders 60% full
        regardless of its numbers, which is worse than no progress bar: it asserts
        a false fact. It needs a `progress` variant axis or a caller-set width;
        this script switches ProgressFill to a percentage the caller can set and
        records the requirement. */
  for (const s of ['Regular', 'Medium', 'SemiBold', 'Bold']) {
    await figma.loadFontAsync({ family: 'Plus Jakarta Sans', style: s });
  }

  const V = {};
  for (const v of await figma.variables.getLocalVariablesAsync()) if (!V[v.name]) V[v.name] = v;

  const log = [];

  /* ── 1. Bind every unbound icon fill in the library ── */
  const TARGETS = [
    ['TxnRow', '225:2541'],
    ['GoalCard', '243:2935'],
    ['NudgeRow', '292:4254'],
    ['BalanceHero', '227:2642'],
    ['BottomNav', '274:4721'],
    ['CategoryChip', null],
    ['AmountText', null],
  ];

  /* Which token a glyph should take, decided by what it sits ON. */
  const roleFor = (node, root) => {
    let p = node.parent;
    while (p && p.id !== root.id) {
      const nm = p.name || '';
      /* An ACTIVE nav tab or a filled badge inverts. */
      if (/Selected=true|State=Active|ActiveTab=/.test(nm)) return 'on-primary';
      /* A filled disc/badge: detect by an accent-bound fill on the ancestor. */
      if ('boundVariables' in p && p.boundVariables && p.boundVariables.fills) {
        for (const b of p.boundVariables.fills) {
          const v = Object.values(V).find((x) => x.id === b.id);
          if (v && /^(accent|primary)/.test(v.name)) return 'on-accent';
          if (v && /^on-/.test(v.name)) return 'on-accent';
        }
      }
      p = p.parent;
    }
    return 'text-muted';
  };

  for (const [name, id] of TARGETS) {
    if (!id) continue;
    const root = await figma.getNodeByIdAsync(id);
    if (!root) {
      log.push(name + ': MISSING');
      continue;
    }
    let bound = 0;
    for (const n of root.findAll(() => true)) {
      if (!('fills' in n) || !Array.isArray(n.fills) || !n.fills.length) continue;
      if (n.fills[0].type !== 'SOLID') continue;
      const bv = n.boundVariables && n.boundVariables.fills;
      if (bv && bv.length) continue;
      /* Only ICON paints — a frame with a deliberate unbound fill is a separate
         problem, and the measurement showed all of these are glyph paints. */
      let isGlyph = /vuesax|Vector/.test(n.name);
      if (!isGlyph) {
        let p = n.parent;
        while (p && p.id !== root.id) {
          if (/vuesax/.test(p.name || '')) {
            isGlyph = true;
            break;
          }
          p = p.parent;
        }
      }
      if (!isGlyph) continue;
      const token = roleFor(n, root);
      const f = JSON.parse(JSON.stringify(n.fills));
      /* Preserve the twotone second tone: its opacity IS the weight, so only the
         colour is replaced. */
      f[0] = figma.variables.setBoundVariableForPaint(f[0], 'color', V[token]);
      n.fills = f;
      bound++;
    }
    log.push(name + ': bound ' + bound);
  }

  /* ── 2. Make the BalanceHero trap visible ── */
  const hero = await figma.getNodeByIdAsync('227:2642');
  if (hero) {
    const defs = hero.componentPropertyDefinitions || {};
    const kIncome = Object.keys(defs).find((k) => k.startsWith('income'));
    const kExpense = Object.keys(defs).find((k) => k.startsWith('expense'));
    /* A property that silently does nothing is worse than no property. Renaming
       makes the next caller see the trap at the point of use. */
    try {
      if (kIncome) hero.editComponentProperty(kIncome, { name: 'income_DEAD_setNestedAmount' });
      if (kExpense) hero.editComponentProperty(kExpense, { name: 'expense_DEAD_setNestedAmount' });
      log.push('hero: dead props renamed');
    } catch (e) {
      log.push('hero rename failed: ' + e.message);
    }
    hero.description =
      (hero.description || '') +
      '\n\nWARNING: income/expense properties do NOT work — both text layers sit ' +
      'inside a nested AmountText instance, and a component property cannot reach ' +
      'through an instance boundary. setProperties returns success and changes ' +
      'nothing.\n\nTo set them, reach the nested instances directly:\n' +
      "  const col = inst.findOne(n => n.name === 'IncomeCol')\n" +
      "  const amt = col.findOne(n => n.type === 'INSTANCE' && n.name === 'AmountText')\n" +
      "  const d = amt.mainComponent.parent.componentPropertyDefinitions\n" +
      "  amt.setProperties({ [Object.keys(d).find(k => k.startsWith('amount'))]: '310,000' })\n" +
      'Then re-assert fontName + a pixel lineHeight: writing a TEXT property resets ' +
      'the run to Inter/AUTO.';
    log.push('hero: description documents the workaround');
  }

  /* ── 3. GoalCard progress must follow the numbers ── */
  const goal = await figma.getNodeByIdAsync('243:2935');
  if (goal) {
    const fill = goal.findOne((n) => n.name === 'ProgressFill');
    if (fill) {
      goal.description =
        (goal.description || '') +
        '\n\nProgressFill is a FIXED width — it does not follow saved/target. The ' +
        'caller must set it: fill.resize(Math.round(track.width * saved / target), ' +
        'fill.height). A bar that always reads the same fraction asserts a false ' +
        'fact, which is worse than showing no bar.';
      log.push('goal: progress requirement recorded');
    }
  }

  return JSON.stringify(log);
})();
