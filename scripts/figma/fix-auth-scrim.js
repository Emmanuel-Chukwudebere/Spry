(async () => {
  /* The three Auth screens are bottom SHEETS, but each sat on plain white with a large empty
     area above it. A sheet with nothing behind it does not read as a modal — it reads as a
     card that failed to fill the screen. The Paywall frame already establishes the pattern
     (scrim + bottom-anchored sheet), so the auth sheets follow it.

     A scrim over an empty background is still the right call: the grey says the sheet is
     temporary and that something is behind it, which is the fact being communicated. The
     alternative — mocking the intro screen behind all three — would triple the content to
     keep in sync for no extra information. */
  const page = figma.root.children.find((p) => p.name === 'Mobile Design');
  await page.loadAsync();
  const log = [];

  for (const S of page.children) {
    if (!/^Auth \/ 2/.test(S.name)) continue;

    /* Idempotent: drop any scrim from a previous run before adding one. */
    for (const c of [...S.children]) if (c.name === 'Scrim') c.remove();

    const scrim = figma.createRectangle();
    scrim.name = 'Scrim';
    scrim.resize(S.width, S.height);
    scrim.fills = [{ type: 'SOLID', color: { r: 0, g: 0, b: 0 }, opacity: 0.4 }];
    S.appendChild(scrim);

    /* ABSOLUTE only makes sense — and is only ALLOWED — inside an auto-layout parent; on a
       `layoutMode: NONE` frame it throws ("Can only set layoutPositioning = ABSOLUTE if the
       parent node has layoutMode !== NONE") and plain x/y already does the job. Check the
       parent instead of assuming a layout technique: the same mistake as the Insights
       empty-state spacer, which tried to use an auto-layout trick on a frame that has none. */
    if (S.layoutMode && S.layoutMode !== 'NONE') scrim.layoutPositioning = 'ABSOLUTE';
    scrim.x = 0;
    scrim.y = 0;

    /* Behind everything. `insertChild(0)` puts a node at the START of the child list, which
       in Figma is the BACK of the z-order — the opposite of how the layers panel reads. Worth
       stating rather than trusting, since getting it backwards would hide the sheet entirely. */
    S.insertChild(0, scrim);

    log.push(`${S.name}: scrim at index 0, front-most = ${S.children[S.children.length - 1].name}`);
  }
  return JSON.stringify(log.length ? log : ['no Auth / 2* frames found']);
})();
