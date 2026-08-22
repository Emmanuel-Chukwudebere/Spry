(async () => {
  /* COACH — wireframe fidelity, per the user: "what you are designing is what i will use
     as wireframes, not the main thing." So: real DS instances, real copy, correct
     structure and order. No pixel-polish loop.

     The locked decisions this screen has to express:
       - Chat is a MODAL raised from the Composer, NOT a tab. Hence ChatTopBar with a
         back affordance rather than a BottomNav — the nav component only has
         Home|Goals|Insights, which independently confirms there is no Coach tab.
       - The coach GREETS FIRST. Frame 2 is that state, and it is the more common entry.
       - Rich content sits as a THREAD SIBLING, not inside a bubble — the ProposalCard
         below is a peer of the messages, so it can be full-width and tappable.
       - The coach bubble has NO background; the user's does. Role=Coach vs Role=User
         already encodes this in the component.
       - Streaming is token-by-token, so a TypingIndicator is a real state worth drawing. */
  for (const s of ['Regular', 'Medium', 'SemiBold', 'Bold']) {
    await figma.loadFontAsync({ family: 'Plus Jakarta Sans', style: s });
  }

  const page = figma.root.children.find((p) => p.name === 'Mobile Design');
  for (const c of [...page.children]) if (/^Coach \//.test(c.name)) c.remove();

  const V = {};
  for (const v of await figma.variables.getLocalVariablesAsync()) if (!V[v.name]) V[v.name] = v;
  const bind = (n, name) => {
    const v = V[name];
    if (!v || !('fills' in n)) return;
    const a = JSON.parse(JSON.stringify(n.fills));
    if (!a.length) a.push({ type: 'SOLID', color: { r: 0, g: 0, b: 0 } });
    a[0] = figma.variables.setBoundVariableForPaint(a[0], 'color', v);
    n.fills = a;
  };
  const key = (comp, p) =>
    Object.keys(comp.componentPropertyDefinitions || {}).find((k) => k.startsWith(p + '#') || k === p);

  /* #70 — CAPTURE BEFORE, RESTORE AFTER.
     Writing a TEXT property on an instance resets the layer's typography to the component's
     raw state and can drop its bound fill. The first version of this only repaired the FONT,
     which left two other things broken and invisible:

       - LINE HEIGHT reverted to AUTO on all three Coach bubbles. AUTO is the input to the
         unclosable Figma-to-CSS diff, and the gate flags it — but only once you look.
       - The bound FILL can vanish, which is the Ghost CTA: `#f7f7f8` label on white at
         ~1.04:1, invisible, and the gate PASSED it because binding and legibility are
         different questions.

     Guessing the intended values afterwards is not possible — so record them first and put
     back only what actually changed. Restoring unconditionally would overwrite a value the
     property write was *supposed* to change. */
  /* KEYED BY NAME AND ORDINAL, NOT BY NODE ID. The first version keyed on `t.id`, and it
     silently restored nothing: `setProperties` REPLACES an instance's text children, so every
     id in the snapshot is stale by the time the restore runs and every lookup misses. The
     build reported success and all three Coach bubbles stayed Inter with AUTO line-height —
     the gate caught it, the log did not.

     Layer names are stable across a property write (they come from the component), so
     name + ordinal survives the swap. */
  const textKey = (t, seenNames) => {
    const n = t.name || 'TEXT';
    const i = seenNames.get(n) || 0;
    seenNames.set(n, i + 1);
    return n + '#' + i;
  };

  const captureText = (inst) => {
    const snap = new Map();
    const seenNames = new Map();
    for (const t of inst.findAll((n) => n.type === 'TEXT')) {
      snap.set(textKey(t, seenNames), {
        font: t.fontName,
        size: t.fontSize,
        lineHeight: t.lineHeight,
        letterSpacing: t.letterSpacing,
        fillVar: t.boundVariables?.fills?.[0]?.id || null,
      });
    }
    return snap;
  };

  const restoreText = async (inst, snap) => {
    const seenNames = new Map();
    let restored = 0;
    for (const t of inst.findAll((n) => n.type === 'TEXT')) {
      const was = snap.get(textKey(t, seenNames));
      if (!was) continue;
      restored++;

      if (t.fontName.family === 'Inter' || t.hasMissingFont) {
        const family = was.font.family === 'Inter' ? 'Plus Jakarta Sans' : was.font.family;
        await figma.loadFontAsync({ family, style: was.font.style });
        t.fontName = { family, style: was.font.style };
      }
      /* AUTO is never intended here — every text style in this DS sets an explicit pixel
         line-height. If it reverted to AUTO, put the captured value back. */
      if (t.lineHeight.unit === 'AUTO' && was.lineHeight.unit !== 'AUTO') t.lineHeight = was.lineHeight;
      if (was.letterSpacing && t.letterSpacing.value !== was.letterSpacing.value) {
        t.letterSpacing = was.letterSpacing;
      }
      /* Only re-assert the fill if the binding was actually LOST. Re-binding a fill the
         write legitimately changed would undo a correct override. */
      if (was.fillVar && !t.boundVariables?.fills?.[0]) {
        const v = await figma.variables.getVariableByIdAsync(was.fillVar);
        if (v) {
          const a = JSON.parse(JSON.stringify(t.fills));
          if (a.length) {
            a[0] = figma.variables.setBoundVariableForPaint(a[0], 'color', v);
            t.fills = a;
          }
        }
      }
    }
    /* Say so when a snapshot matched NOTHING. A restore that quietly no-ops is exactly the
       failure this whole helper exists to prevent. */
    if (snap.size && !restored) inst.name += ' [RESTORE MATCHED 0]';
    return restored;
  };

  const place = async (parent, id, props, w) => {
    const node = await figma.getNodeByIdAsync(id);
    if (!node) throw new Error('component ' + id + ' not found');
    /* A COMPONENT_SET has no createInstance — instantiate its defaultVariant. Any
       component with a VARIANT property is a SET, which is most of this DS. The property
       DEFINITIONS still live on the set, so read them from there and write to the
       instance. */
    const comp = node.type === 'COMPONENT_SET' ? node.defaultVariant : node;
    const defs = node;
    const inst = comp.createInstance();
    parent.appendChild(inst);
    if (props) {
      const mapped = {};
      const missing = [];
      for (const [p, val] of Object.entries(props)) {
        const k = key(defs, p);
        if (k) mapped[k] = val;
        else missing.push(p);
      }
      /* Name the properties that do not exist on the component. Silently dropping an
         unknown prop is how a screen ends up showing component defaults while the build
         log says everything succeeded. */
      if (missing.length) inst.name += ' [NO SUCH PROP: ' + missing.join(',') + ']';
      if (Object.keys(mapped).length) {
        const snap = captureText(inst);
        try {
          inst.setProperties(mapped);
        } catch (e) {
          /* Report rather than swallow — a silently skipped property write is how the
             salary row once rendered as a debit. */
          inst.name += ' [PROPS FAILED: ' + e.message.slice(0, 40) + ']';
        }
        await restoreText(inst, snap);
      }
    }
    if (w === 'fill') inst.layoutSizingHorizontal = 'FILL';
    /* A USER message hugs its text and sits on the right; only the coach's answers run the
       full column. Filling both makes the thread a stack of identical slabs and throws
       away the strongest cue in any chat UI — which side a message is on. Capped so a long
       question still wraps instead of spanning the screen. */
    if (w === 'user') {
      inst.layoutSizingHorizontal = 'HUG';
      inst.layoutAlign = 'MAX';
      try {
        inst.maxWidth = 286;
      } catch (e) {
        /* older file schema — the cap is a nicety, the alignment is the point */
      }
    }
    return inst;
  };

  const sp = (parent, h) => {
    const r = figma.createFrame();
    r.name = 'space-' + h;
    r.resize(10, h);
    r.fills = [];
    parent.appendChild(r);
    r.layoutSizingHorizontal = 'FILL';
    return r;
  };

  const screen = (name, x) => {
    const f = figma.createFrame();
    f.name = name;
    f.x = x;
    f.y = 0;
    f.resize(390, 844);
    f.clipsContent = true;
    bind(f, 'bg');
    f.layoutMode = 'VERTICAL';
    f.primaryAxisSizingMode = 'FIXED';
    f.counterAxisSizingMode = 'FIXED';
    f.itemSpacing = 0;
    f.paddingTop = 0;
    f.paddingBottom = 0;
    f.paddingLeft = 0;
    f.paddingRight = 0;
    page.appendChild(f);
    return f;
  };

  /* A padded column for the thread, so bubbles get the app's 20px gutter while the
     ChatTopBar and Composer stay full-bleed. */
  const column = (parent, gap) => {
    const c = figma.createFrame();
    c.name = 'Thread';
    c.fills = [];
    parent.appendChild(c);
    c.layoutMode = 'VERTICAL';
    c.itemSpacing = gap;
    c.paddingLeft = 20;
    c.paddingRight = 20;
    c.paddingTop = 16;
    c.paddingBottom = 16;
    c.layoutSizingHorizontal = 'FILL';
    c.layoutSizingVertical = 'HUG';
    return c;
  };

  const log = [];

  /* ══ FRAME 1 — an active thread ══ */
  {
    const S = screen('Coach / 1 · Thread', 5400);
    await place(S, '417:6587', { title: 'August spending', HasBack: 'true' }, 'fill');

    const T = column(S, 18);
    await place(T, '251:3765', {
      Role: 'Coach',
      body: 'Morning, Emmanuel. You have spent ₦186,400 this month — ₦70,000 of it rent.',
      hasCitation: false,
    }, 'fill');
    await place(T, '251:3765', { Role: 'User', body: 'how much on transport?', hasCitation: false }, 'user');
    await place(T, '251:3765', {
      Role: 'Coach',
      body: '₦26,000 across 9 rides — down ₦9,000 on July. Most of it was Bolt on weekday mornings.',
      hasCitation: true,
    }, 'fill');

    /* Rich content as a SIBLING of the bubbles, not nested inside one. That is the whole
       point of the decision: a card the coach produced is the coach's answer, and it gets
       the full column width and its own tap target. */
    const proposal = await place(T, '270:4429', null, 'fill');
    /* ProposalCard exposes no properties, and its CategoryChip is a NESTED instance, so
       "Category" cannot be set through the card. Reach the nested chip directly — otherwise
       the one card on the screen that is meant to show a RESOLVED transaction shows the
       placeholder instead, which undercuts the whole point of a proposal. */
    {
      const chip = proposal.findOne((n) => n.type === 'INSTANCE' && /CategoryChip/i.test(n.name));
      if (chip) {
        const cdefs = chip.mainComponent?.parent?.componentPropertyDefinitions
          || chip.mainComponent?.componentPropertyDefinitions || {};
        const ck = Object.keys(cdefs).find((x) => x.startsWith('name'));
        if (ck) {
          const csnap = captureText(chip);
          try { chip.setProperties({ [ck]: 'Groceries' }); } catch (e) { chip.name += ' [cat failed]'; }
          await restoreText(chip, csnap);
        }
      }
    }

    /* Streaming: the next answer is mid-arrival. */
    await place(T, '263:3969', null);

    /* Push the composer to the bottom edge — a thread grows from the top but the input is
       fixed chrome. */
    const grow = sp(S, 8);
    grow.name = 'Grow';
    grow.layoutGrow = 1;

    const prompts = column(S, 8);
    prompts.name = 'SuggestedPrompts';
    prompts.paddingBottom = 8;
    await place(prompts, '259:3964', { text: 'Where can I cut ₦20,000?' }, 'fill');

    await place(S, '266:4314', { State: 'Idle', placeholder: 'Ask, or log an expense', hasAttach: true, hasVoice: true }, 'fill');

    log.push(`${S.name} h=${Math.round(S.height)}`);
  }

  /* ══ FRAME 2 — the greeting, which is the usual entry ══ */
  {
    const S = screen('Coach / 2 · Greeting', 5850);
    await place(S, '417:6587', { title: 'New conversation', HasBack: 'true' }, 'fill');

    const T = column(S, 18);
    await place(T, '251:3765', {
      Role: 'Coach',
      body: 'Morning, Emmanuel. Rent took ₦70,000 of your ₦186,400 this month. Ask me anything, or just tell me what you spent.',
      hasCitation: false,
    }, 'fill');

    const grow = sp(S, 8);
    grow.name = 'Grow';
    grow.layoutGrow = 1;

    /* Three prompts, not one: with an empty thread the prompts ARE the interface, and
       their job is to teach what the coach can be asked. */
    const prompts = column(S, 8);
    prompts.name = 'SuggestedPrompts';
    prompts.paddingBottom = 8;
    for (const t of ['Where can I cut ₦20,000?', 'How much did I spend on transport?', 'Am I on track for Japa?']) {
      await place(prompts, '259:3964', { text: t }, 'fill');
    }

    await place(S, '266:4314', { State: 'Idle', placeholder: 'Ask, or log an expense', hasAttach: true, hasVoice: true }, 'fill');

    log.push(`${S.name} h=${Math.round(S.height)}`);
  }

  /* Report any instance whose property write failed, by name, so a wireframe never ships
     a component silently showing its defaults. */
  const failed = [];
  for (const c of page.children) {
    if (!/^Coach \//.test(c.name)) continue;
    for (const n of c.findAll((n) => /PROPS FAILED|NO SUCH PROP/.test(n.name))) failed.push(n.name);
  }
  log.push(failed.length ? 'FAILED: ' + failed.join(' | ') : 'all property writes OK');

  return JSON.stringify(log);
})();
