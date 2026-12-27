// §3.3.257: what the upgrade check puts in the page before the game's own scripts. The clock is the smoke
// test's (scripts/smoke/shim.mjs); the difference is that nothing here is ever cleared: both builds are served
// from one origin, so the newer one opens the very storage the older one left, as on the portal.
//
// The stand-in Bridge is the portal's: storage of its own (under `pg:` in localStorage, answered late, as a real one
// is), and a till that remembers what was paid for between visits. No money and no network anywhere.

/** Where the stand-in Bridge keeps the game's keys, and its own till. */
export const PG = 'pg:';
export const TILL = 'test:till';

/**
 * The script for every new document. `bridge`: the portal's Bridge (else the page stands alone and the game
 * keeps its save in localStorage). `spend`: whether the till lets a paid pack be spent. `collector`: a local
 * server the game's own requests are sent on to, as they are (null: each is answered 204). `shift`: ms the
 * wall clock is set by. `lang`: the player's own language, as the Bridge says it.
 */
export const page = ({ bridge = true, spend = true, collector = null, shift = 0, lang = 'en' } = {}) => `(() => {
  let t = 0;
  let q = [];
  window.requestAnimationFrame = (cb) => { q.push(cb); return q.length; };
  window.cancelAnimationFrame = () => {};
  Object.defineProperty(performance, 'now', { value: () => t, configurable: true });
  window.__clock = {
    get t() { return t; },
    beat(ms) { t += ms; const due = q; q = []; for (const cb of due) { try { cb(t); } catch (e) { reportError(e); } } },
    beats(n, ms) { for (let i = 0; i < n; i++) this.beat(ms); },
  };
  const SHIFT = ${shift};
  if (SHIFT) {
    const D = Date;
    window.Date = class extends D {
      constructor(...a) { if (a.length) super(...a); else super(D.now() + SHIFT); }
      static now() { return D.now() + SHIFT; }
    };
  }
  const HOME = 'https://dx.gamestao.com';
  const TO = ${JSON.stringify(collector)};
  const fetch0 = window.fetch.bind(window);
  window.fetch = (u, o) => {
    const url = String(typeof u === 'string' ? u : (u && u.url) || u);
    if (!url.startsWith(HOME)) return fetch0(u, o);
    return TO ? fetch0(TO + url.slice(HOME.length), o) : Promise.resolve(new Response(null, { status: 204 }));
  };
  const beacon0 = navigator.sendBeacon.bind(navigator);
  navigator.sendBeacon = (u, body) => {
    const url = String(u);
    if (!url.startsWith(HOME)) return beacon0(u, body);
    return TO ? beacon0(TO + url.slice(HOME.length), body) : true;
  };
  const WS0 = window.WebSocket;
  window.WebSocket = class extends WS0 {
    constructor(u, p) {
      if (String(u).includes('dx.gamestao.com')) throw new DOMException('offline in the upgrade check', 'SecurityError');
      super(u, p);
    }
  };
  if (!${bridge}) return;
  const no = () => {};
  const late = (f) => new Promise((ok, bad) => setTimeout(() => { try { ok(f()); } catch (e) { bad(e); } }, 1));
  const till = () => JSON.parse(localStorage.getItem('${TILL}') || '[]');
  const keep = (l) => localStorage.setItem('${TILL}', JSON.stringify(l));
  const PRICES = { no_ads: '2.99', starter_pack: '4.99', cash_pack_small: '0.99' };
  // jwt: what our own server is asked to check; this one is nobody's
  const bought = (id) => ({ id, orderId: 'test-' + id, purchaseToken: 'test-token-' + id, jwt: 'test.' + id + '.none' });
  window.bridge = {
    initialize: () => late(no),
    EVENT_NAME: { PAUSE_STATE_CHANGED: 'p', AUDIO_STATE_CHANGED: 'a', INTERSTITIAL_STATE_CHANGED: 'i', REWARDED_STATE_CHANGED: 'r' },
    platform: {
      id: 'playgama', language: ${JSON.stringify(lang)}, isAudioEnabled: true, on: no, sendMessage: no,
      get payload() { return new URLSearchParams(location.search).get('payload'); },
    },
    advertisement: { isRewardedSupported: false, on: no, off: no, showInterstitial: no, showRewarded: no },
    payments: {
      isSupported: true,
      getCatalog: () => late(() => Object.keys(PRICES).map((id) => ({ id, price: '$' + PRICES[id] }))),
      purchase: (id) => late(() => { keep([...till(), id]); return bought(id); }),
      consumePurchase: (id) => late(() => {
        if (!${spend}) throw new Error('the till is shut');
        keep(till().filter((x) => x !== id));
        return { id };
      }),
      getPurchases: () => late(() => till().map(bought)),
    },
    storage: {
      get: (keys) => late(() => keys.map((k) => localStorage.getItem('${PG}' + k))),
      set: (keys, vals) => late(() => { keys.forEach((k, i) => localStorage.setItem('${PG}' + k, vals[i])); }),
      delete: (keys) => late(() => { keys.forEach((k) => localStorage.removeItem('${PG}' + k)); }),
    },
  };
})();`;
