(async () => {
  /* Top padding was 60px on every onboarding frame — an iOS-native habit, wrong here.
     Spry is a PWA at display:standalone, and the shipped TopBar
     (components/nav/top-bar.tsx:52) uses:
         p-2 pt-[max(0.5rem,env(safe-area-inset-top))]
     i.e. 8px normally, expanding only on a notched device. Matching the code: 20px
     of top padding on a screen frame (8px shell + 12px breathing room under the
     status bar), which is what the reference screens sit at too.

     Bottom padding also drops from 24 to 16: the CTA is the last element and does
     not need a 24px shelf under it on a 844px canvas. */
  const page = figma.root.children.find((p) => p.name === 'Mobile Design');
  const log = [];
  for (const f of page.children) {
    if (f.type !== 'FRAME') continue;
    if (f.layoutMode !== 'VERTICAL') continue;
    const before = f.paddingTop;
    f.paddingTop = 20;
    f.paddingBottom = 16;
    log.push(f.name.slice(0, 44) + ': pt ' + before + '->20');
  }
  return JSON.stringify(log);
})();
