// What the smoke test puts in the page before the game's own scripts (T03 split it out of scripts/smoke.mjs),
// the saves its runs start from, and the lit-canvas probe.
//
// The clock is capture_cover.mjs's: requestAnimationFrame only queues, and performance.now() is whatever
// the script last stepped it to, so a run plays the same on a slow CI box as on a fast one.

/** The save key the game reads (src/saveStore.ts). */
const KEY = 'dummy-brawl-v1';

/**
 * A veteran: every door on the card is open (the shift and the free race at 3 races, launch at 2), the
 * garage has something to sell, and there is cash for the free race's stakes. The race the bot rides at
 * boot is the cup's last, so the cup ends on it and the card offers the division picker after (it hides
 * mid-cup). No store here: the run has no `?fakeads`, so this is the host that sells nothing.
 */
export const VETERAN = '{"races":20,"div":2,"cash":5000,"garage":{"cur":3,"owned":[0,3]},"cup":{"race":3,"pts":[]}}';

/**
 * T03: a save in today's format (v5) with every field S11–S17 added in use: the profile's counts, a promotion
 * behind it (so the garage has the licence office at its head), the pit's services, the book and the week's tasks, and
 * what the store sold. Past race 6, so the garage has its looks and its pit tabs.
 */
export const CURRENT = JSON.stringify({
  v: 5,
  played: 3,
  at: 1,
  races: 24,
  div: 1,
  tier: 1,
  cash: 9000,
  show: 1200,
  reborn: 1,
  garage: { cur: 3, owned: [0, 3] },
  cup: { race: 3, pts: [] },
  pit: { insure: true },
  prof: {},
  col: { n: { near: 40, shoves: 12, falls: 6, tasks: 2 }, ach: [], book: [] },
  mon: { starter: true },
});

/** The fake clock, as source to stand first in a page's script: the upgrade check's page has it too (scripts/upgrade/
 *  page.mjs). Its own copy of it went without `go`, and that check stopped at its first frame (§3.3.279). */
export const CLOCK = `let t = 0;
  let q = [];
  window.requestAnimationFrame = (cb) => { q.push(cb); return q.length; };
  window.cancelAnimationFrame = () => {};
  Object.defineProperty(performance, 'now', { value: () => t, configurable: true });
  window.__clock = {
    get t() { return t; },
    // a frame that throws is reported as uncaught, as the browser would, and the rest of the frame still runs
    beat(ms) { t += ms; const due = q; q = []; for (const cb of due) { try { cb(t); } catch (e) { reportError(e); } } },
    beats(n, ms) { for (let i = 0; i < n; i++) this.beat(ms); },
    // §3.3.278: up to n frames, until a second of real time has gone; how many it did. The pictures asked for pile up
    // unseen (a hundred frames of them, then one call that waits for them all), so every tenth frame waits for its own
    go(n, ms) {
      const end = Date.now() + 1000;
      let k = 0;
      while (k < n) {
        this.beat(ms);
        if (++k % 10) continue;
        this.drawn();
        if (Date.now() >= end) break;
      }
      return k;
    },
    drawn() {
      const g = window.__game && __game.view && document.getElementById('c').getContext('webgl2');
      if (!g || g.isContextLost()) return;
      const was = [g.getParameter(g.READ_FRAMEBUFFER_BINDING), g.getParameter(g.PIXEL_PACK_BUFFER_BINDING)];
      g.bindFramebuffer(g.READ_FRAMEBUFFER, null);
      g.bindBuffer(g.PIXEL_PACK_BUFFER, null);
      g.readPixels(0, 0, 1, 1, g.RGBA, g.UNSIGNED_BYTE, new Uint8Array(4));
      g.bindFramebuffer(g.READ_FRAMEBUFFER, was[0]);
      g.bindBuffer(g.PIXEL_PACK_BUFFER, was[1]);
    },
  };`;

/** The script run in every new document: the fake clock, the save seeded once per run, the collector and the
 *  relay off. */
export const shim = (save, run) => `(() => {
  ${CLOCK}
  try {
    if (sessionStorage.getItem('smoke-run') !== ${JSON.stringify(run)}) {
      localStorage.clear();
      ${save === null ? '' : `localStorage.setItem(${JSON.stringify(KEY)}, ${JSON.stringify(save)});`}
      sessionStorage.setItem('smoke-run', ${JSON.stringify(run)});
    }
  } catch (e) {}
  const ours = (u) => String(u || '').includes('dx.gamestao.com');
  const fetch0 = window.fetch.bind(window);
  window.fetch = (u, o) => (ours(typeof u === 'string' ? u : u && u.url) ? Promise.resolve(new Response(null, { status: 204 })) : fetch0(u, o));
  navigator.sendBeacon = () => true;
  // T17: the relay too (Network.setBlockedURLs does not stop a WebSocket); the game reads a throw as "no relay"
  const WS0 = window.WebSocket;
  window.__sockets = []; // §3.3.255: every one the page opened, for the check that a finished race leaves none open
  window.WebSocket = class extends WS0 {
    constructor(u, p) {
      if (ours(u)) throw new DOMException('offline in the smoke test', 'SecurityError');
      super(u, p);
      window.__sockets.push(this);
    }
  };
})();`;

/** In the page: draw one frame, shrink the canvas onto a small 2D one, and say how much of it is lit.
 *  Read back in the same task as the draw, so the WebGL buffer has not been cleared yet. */
export const LIT = `(() => {
  const st = window.__game && __game.view && __game.view.stage;
  if (!st) return -1;
  st.render();
  const src = document.getElementById('c');
  const c = document.createElement('canvas');
  c.width = 64; c.height = 36;
  const g = c.getContext('2d', { willReadFrequently: true });
  g.drawImage(src, 0, 0, c.width, c.height);
  const px = g.getImageData(0, 0, c.width, c.height).data;
  let lit = 0;
  for (let i = 0; i < px.length; i += 4) if (Math.max(px[i], px[i + 1], px[i + 2]) > 24) lit++;
  return lit / (c.width * c.height);
})()`;
