// Goes into the head of the web build's page, before everything else (scripts/webApp.mjs, P06): dist's page
// has none of it. Plain script, no imports.
(() => {
  // The save. Online the Bridge keeps it, on our own domain under localStorage's `save`; with no Bridge the
  // game reads `dummy-brawl-v1` (src/saveStore.ts), and a player offline would find a career from day one. So
  // with no network the save is copied over, if it is the further on of the two. Back online the game itself
  // takes the further on of the two again.
  const far = (key) => {
    try {
      const s = JSON.parse(localStorage.getItem(key));
      return [Number(s.played ?? s.races) || 0, Number(s.at) || 0];
    } catch {
      return [-1, 0];
    }
  };
  const carry = () => {
    try {
      const [a, b] = [far('save'), far('dummy-brawl-v1')];
      if (a[0] < b[0] || (a[0] === b[0] && a[1] <= b[1])) return;
      localStorage.setItem('dummy-brawl-v1', localStorage.getItem('save'));
      const bak = localStorage.getItem('save_bak');
      if (bak) localStorage.setItem('dummy-brawl-v1-bak', bak);
    } catch {
      /* a private window, or full */
    }
  };
  if (!navigator.onLine) carry();
  window.__noBridge = carry; // the Bridge's script tag calls it when the script does not come

  if (!('serviceWorker' in navigator)) return;
  // Not while a race is on (a new player's first starts by itself): 2.7 MB come down behind it. The title or the
  // results have to have been up for two looks, and the title's button works once the boot is done (src/app/boot.ts).
  const up = (id) => document.getElementById(id)?.classList.contains('hidden') === false;
  let seen = 0;
  const look = setInterval(() => {
    const idle = (up('title') || up('results')) && !document.querySelector('#title button')?.disabled;
    seen = idle ? seen + 1 : 0;
    if (seen < 2) return;
    clearInterval(look);
    navigator.serviceWorker.register('./sw.js').catch(() => {});
  }, 4000);
})();
