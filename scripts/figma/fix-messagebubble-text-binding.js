(async () => {
  /* DS BUG FIX — MessageBubble's TEXT properties were declared but never wired.
     Both variants (Role=Coach, Role=User) expose `body` and `hasCitation`, but the
     inner text layers had `componentPropertyReferences: {}`, so setting `body` on an
     instance did nothing and every bubble rendered the component's placeholder
     ("You spent ₦18,000 on food this week…"). Found while composing the onboarding
     setup screen; it affects the whole chat surface, not just onboarding.

     The fix binds each text layer's `characters` to the property, which repairs all
     existing instances at once. */
  const set = await figma.getNodeByIdAsync('251:3765');
  const defs = set.componentPropertyDefinitions;
  const bodyKey = Object.keys(defs).find((k) => k.startsWith('body'));
  const citeKey = Object.keys(defs).find((k) => k.startsWith('hasCitation'));

  const log = [];
  for (const variant of set.children) {
    const texts = variant.findAll((n) => n.type === 'TEXT');
    /* The body is the longest text run; the citation is the short supporting line
       that `hasCitation` toggles. Ordering by length is stable here because the
       placeholder copy differs by an order of magnitude. */
    const sorted = [...texts].sort((a, b) => b.characters.length - a.characters.length);
    const body = sorted[0];
    const cite = sorted[1];

    if (body && bodyKey) {
      body.componentPropertyReferences = { characters: bodyKey };
      body.name = 'body';
      log.push(variant.name + ' body -> ' + bodyKey);
    }
    /* The citation's VISIBILITY is what `hasCitation` should drive. Its text stays
       literal — there is no property declared for its content. */
    if (cite && citeKey) {
      cite.componentPropertyReferences = { visible: citeKey };
      cite.name = 'citation';
      log.push(variant.name + ' citation.visible -> ' + citeKey);
    }
  }
  return JSON.stringify(log);
})();
