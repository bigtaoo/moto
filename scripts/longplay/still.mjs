// §3.3.267: what keeps the random taps (taps.mjs) as near as it gets to the same way for the same seed, on a busy computer
// and on an idle one (nearly: see there). The smoke test's clock steps the frames by hand; this puts the page's timers and its date on that clock
// too, gives the page dice of the seed's, and lets nothing go on until what the page has asked for (files, the browser's
// own store, sounds, style sheets) has come.

/** The day every run is on. */
export const START = Date.UTC(2026, 11, 28, 12);

/** Goes in after the gauges, which keep the real timers for themselves, and before the smoke test's shim. */
function inPage(seed, start) {
  const raf0 = window.requestAnimationFrame.bind(window);
  const later = window.__lp.rest;

  // the date is the clock's; a page that comes back goes on from where it was
  const KEY = 'taps-t';
  const from = start + Number(sessionStorage.getItem(KEY) ?? 0);
  const now = () => from + Math.round(performance.now());
  addEventListener('pagehide', () => sessionStorage.setItem(KEY, String(now() - start)));
  const Date0 = Date;
  window.Date = class extends Date0 {
    constructor(...a) {
      if (a.length) super(...a);
      else super(now());
    }
    static now() {
      return now();
    }
  };

  // the timers go off as the clock is stepped, the earliest first
  const due = new Map();
  let id = 1e9;
  const set =
    (every) =>
    (f, ms, ...a) => {
      const wait = Math.max(every ? 1 : 0, Number(ms) || 0);
      due.set(++id, { at: performance.now() + wait, f: () => (typeof f === 'function' ? f(...a) : 0), every, wait });
      return id;
    };
  window.setTimeout = set(false);
  window.setInterval = set(true);
  window.clearTimeout = window.clearInterval = (n) => void due.delete(n);
  const ring = () => {
    const t = performance.now();
    const turn = [...due].filter(([, d]) => d.at <= t).sort((a, b) => a[1].at - b[1].at || a[0] - b[0]);
    for (const [n, d] of turn) {
      if (!due.has(n)) continue; // the one before it called it off
      if (d.every) d.at = t + d.wait;
      else due.delete(n);
      try {
        d.f();
      } catch (e) {
        reportError(e);
      }
    }
  };
  let clock;
  Object.defineProperty(window, '__clock', {
    configurable: true,
    get: () => clock,
    set: (c) => {
      const beat = c.beat;
      c.beat = function (ms) {
        beat.call(this, ms);
        ring();
      };
      clock = c;
    },
  });

  // the dice: thrown anew at every step, so that what came a moment sooner or later does not move the rest
  let a = seed >>> 0;
  Math.random = () => {
    a = (a + 0x6d2b79f5) >>> 0;
    let t = Math.imul(a ^ (a >>> 15), 1 | a);
    t = (t + Math.imul(t ^ (t >>> 7), 61 | t)) ^ t;
    return ((t ^ (t >>> 14)) >>> 0) / 4294967296;
  };
  window.confirm = () => false;

  // what the page is waiting for
  let open = 0;
  const count = (p) => {
    open++;
    const done = () => void open--;
    p.then(done, done);
    return p;
  };
  const fetch0 = window.fetch.bind(window);
  window.fetch = (...x) =>
    count(
      fetch0(...x).then(
        async (r) => (
          await r
            .clone()
            .arrayBuffer()
            .catch(() => 0),
          r
        ),
      ),
    );
  const decode0 = BaseAudioContext.prototype.decodeAudioData;
  BaseAudioContext.prototype.decodeAudioData = function (...x) {
    return count(decode0.apply(this, x));
  };
  for (const C of [IDBFactory, IDBObjectStore, IDBIndex])
    for (const k of ['open', 'get', 'getAll', 'getAllKeys', 'put', 'add', 'delete', 'clear', 'count', 'openCursor']) {
      const f = C.prototype[k];
      if (!f) continue;
      C.prototype[k] = function (...x) {
        const r = f.apply(this, x);
        count(
          new Promise((ok) => ['success', 'error'].forEach((e) => r.addEventListener(e, () => ok(0), { once: true }))),
        );
        return r;
      };
    }
  const styled = () => [...document.querySelectorAll('link[rel=stylesheet]')].every((l) => l.sheet);

  let step = 0;
  /** Until nothing the page asked for is on its way and a real frame has been laid out; then new dice. */
  window.__still = async () => {
    for (let quiet = 0, i = 0; quiet < 2 && i < 2000; i++) {
      await new Promise((r) => raf0(r));
      await later(0);
      quiet = open === 0 && styled() && document.fonts.status === 'loaded' ? quiet + 1 : 0;
    }
    a = Math.imul(seed + 1, 0x9e3779b1) ^ Math.imul(++step, 0x85ebca6b);
  };
  /** The dice from the start again: how often the page had to wait while it came up is not the same every time. */
  window.__from = (n) => {
    step = n * 1000;
  };
  // nothing slides or fades: where a button is does not hang on how long the last tap took
  addEventListener('DOMContentLoaded', () => {
    const s = document.createElement('style');
    s.textContent =
      '*,*::before,*::after{animation-duration:0s!important;animation-delay:0s!important;transition:none!important;scroll-behavior:auto!important}';
    document.head.append(s);
  });
}

export const still = (seed) => `(${inPage})(${Number(seed)}, ${START})`;

/**
 * The game has come up: `ok` is true. How many frames that takes hangs on when each file lands, so the clock stands still
 * for it: the frames are let through, with no time gone by. `n` is where the dice go on from.
 */
export async function boot(b, ok, n) {
  for (let i = 0, up = 0; i < 1200; i++) {
    for (let had = -1, same = 0; same < 4; had = b.asked.length) {
      same = had === b.asked.length ? same + 1 : 0;
      await new Promise((r) => setTimeout(r, 30));
    }
    await b.evaluate('window.__still?.()').catch(() => {});
    if (await b.evaluate(ok).catch(() => false)) up++;
    if (up > 5) return void (await b.evaluate(`__from(${Number(n)}); __still()`));
    // a boot that does wait for a timer gets one, late
    await b.evaluate(`window.__clock && __clock.beats(2, ${!up && i > 60 ? 1000 / 60 : 0})`).catch(() => {});
  }
  throw new Error('the game never booted');
}
