(async () => {
  /* Post-build corrections to the onboarding setup screen:
       1. Re-apply `body` now that MessageBubble's TEXT property is actually wired
          (see fix-messagebubble-text-binding.js) and turn the citation OFF — a
          coach asking a setup question has no transactions to cite yet.
       2. Swap the CTA from Style=Primary (blue) to Style=Ink (near-black). Per the
          taste profile the blue accent appears at most twice per screen and is the
          AI/coach signal; here it is already spent on the two selected answer
          chips, so a blue CTA would be the third and would compete with them. */
  const S = await figma.getNodeByIdAsync('407:5126');
  const BUBBLE = await figma.getNodeByIdAsync('251:3765');
  const BUTTON = await figma.getNodeByIdAsync('135:828');
  const defs = BUBBLE.componentPropertyDefinitions;
  const bodyKey = Object.keys(defs).find((k) => k.startsWith('body'));
  const citeKey = Object.keys(defs).find((k) => k.startsWith('hasCitation'));

  const log = [];
  const copy = {
    'Bubble / question':
      'Before I can be useful — how does money reach you? Tap everything that fits.',
    'Bubble / response':
      "Two sources — I'll smooth the uneven months. Roughly how much lands per month?",
  };
  for (const [name, body] of Object.entries(copy)) {
    const b = S.findOne((n) => n.name === name);
    if (!b) continue;
    const props = { [bodyKey]: body };
    if (citeKey) props[citeKey] = false;
    b.setProperties(props);
    const t = b.findOne((n) => n.type === 'TEXT' && n.name === 'body');
    log.push(name + ' -> ' + (t ? t.characters.slice(0, 28) : 'NO BODY NODE'));
  }

  /* CTA -> Ink */
  const old = S.findOne((n) => n.name === 'CTA');
  const inkV = BUTTON.children.find(
    (c) => /Style=Ink/.test(c.name) && /Size=Large/.test(c.name) && /State=Default/.test(c.name),
  );
  if (old && inkV) {
    const idx = S.children.indexOf(old);
    const ink = inkV.createInstance();
    ink.name = 'CTA';
    S.insertChild(idx, ink);
    const kLabel = Object.keys(BUTTON.componentPropertyDefinitions).find((k) =>
      k.startsWith('label'),
    );
    ink.setProperties({ [kLabel]: "That's right" });
    ink.layoutSizingHorizontal = 'FILL';
    old.remove();
    log.push('CTA -> Ink h' + Math.round(ink.height));
  }
  return JSON.stringify(log);
})();
