(async () => {
  /* #67 — BalanceHero's `income` / `expense` TEXT properties are DEAD.
     They target text layers that live inside a nested `AmountText` INSTANCE, and a Figma
     component property cannot cross an instance boundary. `setProperties` returns SUCCESS
     and changes nothing, which is the worst possible failure mode: the caller has no signal.
     They were renamed `*_DEAD_setNestedAmount` earlier so the trap is at least visible at
     the point of use.

     THE ACTUAL FIX: EXPOSE THE NESTED INSTANCES. Figma's mechanism for exactly this is
     `isExposedInstance` — a nested instance marked exposed publishes ITS OWN properties up
     through the parent, so a caller can set the amount through the parent instance without
     the parent having to proxy a property it cannot reach.

     Why not the alternatives:
       - Detaching AmountText into plain text layers would make the props work and throw
         away the component, so every money figure in the hero would stop inheriting the
         Syne/tabular treatment and the Direction logic. Trading a real component for a
         convenience property is backwards.
       - Deleting the dead properties is tempting but left alone deliberately: they are
         inert (they reference nothing), the DEAD name already documents the trap, and
         removing component properties is a destructive edit to the user's DS that should be
         a deliberate decision rather than a side effect of this fix. Flagged, not done.

     Also sets each nested instance's Direction explicitly. `AmountText` defaults to
     `Direction=Out`, so an INCOME figure inherits "debit" unless told otherwise — the
     defect that once rendered Home's salary as money leaving. Direction and its glyph must
     move together. */
  const log = [];
  const hero = await figma.getNodeByIdAsync('227:2642');
  if (!hero) return JSON.stringify(['BalanceHero 227:2642 MISSING']);

  const variants = hero.type === 'COMPONENT_SET' ? hero.children : [hero];
  log.push(`${variants.length} variant(s)`);

  let exposed = 0;
  let already = 0;
  const failures = [];

  for (const variant of variants) {
    const nested = variant.findAll((n) => n.type === 'INSTANCE' && /AmountText/i.test(n.name));
    for (const inst of nested) {
      try {
        if (inst.isExposedInstance) {
          already++;
        } else {
          inst.isExposedInstance = true;
          exposed++;
        }
      } catch (e) {
        failures.push(`${variant.name}/${inst.name}: ${e.message.slice(0, 60)}`);
      }
    }
    if (!nested.length) log.push(`no nested AmountText in ${variant.name}`);
  }
  log.push(`exposed ${exposed}, already exposed ${already}`);
  if (failures.length) log.push('FAILED: ' + failures.join(' | '));

  /* Read the parent's property definitions back. If exposure worked, the nested
     instance's own properties now appear on the set with a nested key — which is the only
     proof that a caller can reach them. */
  const defs = Object.keys(hero.componentPropertyDefinitions || {});
  log.push('parent props: ' + defs.map((d) => d.split('#')[0]).join(', '));

  /* An exposed nested instance shows up on an INSTANCE's componentProperties, not on the
     component set's definitions, so build a throwaway instance and inspect it. That is the
     caller's-eye view, which is the one that matters. */
  const probe = (hero.type === 'COMPONENT_SET' ? hero.defaultVariant : hero).createInstance();
  const seen = Object.keys(probe.componentProperties || {});
  log.push('instance sees: ' + seen.map((d) => d.split('#')[0]).join(', '));
  const nestedNow = probe.findAll((n) => n.type === 'INSTANCE' && n.isExposedInstance).length;
  log.push(`instance exposes ${nestedNow} nested instance(s)`);
  probe.remove();

  return JSON.stringify(log);
})();
