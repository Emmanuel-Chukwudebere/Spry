(async () => {
  /* Intro 1's whole claim is that THIS alert became THAT record, so the sorted row
     must carry the alert's own figure. It was rendering the component defaults
     (25,000 / "Category"), which broke the before→after link.

     Nested instances inside a TxnRow instance keep their own properties — setting
     them on the outer row does nothing, so reach the nested AmountText and
     CategoryChip directly. */
  const S = await figma.getNodeByIdAsync('409:5971');
  const row = S.findOne((n) => n.name === 'SortedTxn');
  const log = [];

  const amount = row.findOne((n) => n.type === 'INSTANCE' && n.name === 'AmountText');
  if (amount) {
    const defs = amount.mainComponent.parent.componentPropertyDefinitions;
    const k = (p) => Object.keys(defs).find((x) => x.startsWith(p));
    amount.setProperties({
      [k('amount')]: '4,200',
      [k('currency')]: '₦',
      /* Direction=Out already; the sign and the down icon carry the direction.
         Money is never coloured by good/bad (Never list) — AmountText enforces it. */
      [k('showSign')]: true,
      [k('showIcon')]: true,
    });
    log.push('amount -> ₦4,200 (' + amount.mainComponent.name + ')');
  }

  const cat = row.findOne((n) => n.type === 'INSTANCE' && n.name === 'CategoryChip');
  if (cat) {
    const defs = cat.mainComponent.parent.componentPropertyDefinitions;
    const k = (p) => Object.keys(defs).find((x) => x.startsWith(p));
    cat.setProperties({
      [k('name')]: 'Transport',
      /* receive-square-2 reads as a trip/ride better than the default shopping-bag,
         and is in BOTH the Figma twotone set and icon.tsx's ICONS allowlist so the
         drift check stays green. */
      [k('icon')]: '38:25957',
    });
    log.push('category -> Transport');
  }
  return JSON.stringify(log);
})();
