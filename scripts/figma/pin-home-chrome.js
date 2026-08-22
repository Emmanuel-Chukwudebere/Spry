(async () => {
  /* Applies the two structural fixes to the EXISTING Home frames, rather than
     re-running the whole builder — the full rebuild timed out at 90s, and a
     timeout is not a rollback: a retry would have duplicated the frames.

     1. THE COMPOSER + BOTTOMNAV IS PERSISTENT CHROME (TASTE.md → "Chat is a modal
        that expands from the Composer"), so it must not sit in the content flow.
        In flow it was displaced 211px off-canvas by the content above it — a
        modelling error, not a spacing one: a pinned bar cannot be pushed off the
        screen by the page. ABSOLUTE + STRETCH/MAX constraints is how Figma models
        chrome that content scrolls under, and the screen's bottom padding is set
        to the bar's height so the last row stays reachable instead of being
        permanently hidden beneath the glass.

     2. THE NUDGEROW WAS A SECOND COACH VOICE. TASTE.md's one-voice rule — locked
        by the user — makes Home's headline the thread's most recent coach message.
        A NudgeRow carrying a DIFFERENT coach line on the same screen means the
        coach says two unrelated things at once, which is exactly the "dashboard
        with a chatbot bolted on" the rule exists to prevent. Nudges arrive in the
        thread; the bell is the catch-up route for anything older. */
  const log = [];

  for (const id of ['445:10887', '445:11172']) {
    const S = await figma.getNodeByIdAsync(id);
    if (!S) {
      log.push(id + ': MISSING');
      continue;
    }

    /* Drop the duplicate coach voice, and the spacer that only existed to push the
       nav down — once the bar is pinned, reserving flow space for it double-counts. */
    for (const c of [...S.children]) {
      if (/^NudgeRow/.test(c.name) || c.name === 'Grow') c.remove();
    }

    const nav = S.children.find((c) => /BottomNav/.test(c.name));
    if (nav) {
      nav.layoutPositioning = 'ABSOLUTE';
      nav.layoutSizingHorizontal = 'FIXED';
      nav.resize(390, nav.height);
      nav.x = 0;
      nav.y = S.height - nav.height;
      nav.constraints = { horizontal: 'STRETCH', vertical: 'MAX' };
      S.paddingBottom = Math.round(nav.height);
    }

    let flow = S.paddingTop + S.paddingBottom;
    for (const c of S.children) if (c.layoutPositioning !== 'ABSOLUTE') flow += c.height;
    log.push(
      S.name + ': flow ' + Math.round(flow) + '/' + S.height + ', navY ' + (nav ? Math.round(nav.y) : '-'),
    );
  }

  return JSON.stringify(log);
})();
