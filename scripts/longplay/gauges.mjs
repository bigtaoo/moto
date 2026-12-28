// §3.3.267: what a page left open for hours is weighed by. `GAUGES` goes into the page before the game and before the
// smoke test's shim (it keeps the real clock and the real timers for itself): it counts what the page makes and gives
// back on the graphics card, its timers and its frames, and carries the few steps the routes are made of (`__lp`).
// `weigh` reads one set of numbers, after the garbage has been taken out twice.

import { sleep } from '../smoke/browser.mjs';
import { heap, sides } from './heap.mjs';

/** Run in the page. `stacks`: also keep who set each timer and made each thing on the graphics card (slow). */
function inPage(stacks) {
  const now = performance.now.bind(performance);
  const later = window.setTimeout.bind(window);
  const from = () => (stacks ? new Error().stack.split('\n').slice(3, 9).join('\n') : '');
  const contexts = [];
  const canvas0 = HTMLCanvasElement.prototype.getContext;
  const kinds = {
    buffers: ['createBuffer', 'deleteBuffer'],
    textures: ['createTexture', 'deleteTexture'],
    programs: ['createProgram', 'deleteProgram'],
    vaos: ['createVertexArray', 'deleteVertexArray'],
    framebuffers: ['createFramebuffer', 'deleteFramebuffer'],
    renderbuffers: ['createRenderbuffer', 'deleteRenderbuffer'],
  };
  const books = new WeakMap(); // a context's counts
  const alive = new WeakMap(); // a thing on the card: its bytes, while it has not been deleted
  HTMLCanvasElement.prototype.getContext = function (kind, ...rest) {
    const c = canvas0.call(this, kind, ...rest);
    if (c && /webgl/.test(kind) && !books.has(c)) {
      books.set(c, {
        bytes: 0,
        bound: {},
        who: new Map(),
        ...Object.fromEntries(Object.keys(kinds).map((k) => [k, 0])),
      });
      contexts.push(new WeakRef(c));
    }
    return c;
  };
  const gl = WebGL2RenderingContext.prototype;
  for (const [kind, [make, drop]] of Object.entries(kinds)) {
    const make0 = gl[make];
    const drop0 = gl[drop];
    gl[make] = function () {
      const x = make0.call(this);
      const b = books.get(this);
      if (x && b) {
        b[kind]++;
        const by = `${kind} ${from()}`;
        alive.set(x, { bytes: 0, by });
        if (stacks) b.who.set(by, (b.who.get(by) ?? 0) + 1);
      }
      return x;
    };
    gl[drop] = function (x) {
      const a = x && alive.get(x);
      const b = books.get(this);
      if (a && b) {
        alive.delete(x);
        b[kind]--;
        b.bytes -= a.bytes;
        if (stacks) b.who.set(a.by, b.who.get(a.by) - 1);
      }
      return drop0.call(this, x);
    };
  }
  const bind0 = gl.bindBuffer;
  gl.bindBuffer = function (at, x) {
    const b = books.get(this);
    if (b) b.bound[at] = x;
    return bind0.call(this, at, x);
  };
  const data0 = gl.bufferData;
  gl.bufferData = function (at, what, ...rest) {
    const b = books.get(this);
    const a = b?.bound[at] && alive.get(b.bound[at]);
    if (a) {
      const bytes = typeof what === 'number' ? what : (what?.byteLength ?? 0);
      b.bytes += bytes - a.bytes;
      a.bytes = bytes;
    }
    return data0.call(this, at, what, ...rest);
  };
  const ticking = new Map();
  const waiting = new Map();
  const every0 = window.setInterval.bind(window);
  const stop0 = window.clearInterval.bind(window);
  const cancel0 = window.clearTimeout.bind(window);
  window.setInterval = (f, ms, ...a) => {
    const id = every0(f, ms, ...a);
    ticking.set(id, `${ms} ms ${from()}`);
    return id;
  };
  window.setTimeout = (f, ms, ...a) => {
    const id = later(() => {
      waiting.delete(id);
      typeof f === 'function' ? f(...a) : 0;
    }, ms);
    waiting.set(id, `${ms} ms ${from()}`);
    return id;
  };
  // one list of ids for both, as in the browser
  window.clearInterval = window.clearTimeout = (id) => {
    ticking.delete(id);
    waiting.delete(id);
    stop0(id);
    cancel0(id);
  };

  const one = (s, within = document) => within.querySelector(s);
  const shown = (s) => !!one(s) && !one(s).classList.contains('hidden');
  const STEP = 1000 / 30;
  const L = {
    now,
    one,
    shown,
    ticking,
    waiting,
    /** Real milliseconds. */
    rest: (ms) => new Promise((r) => later(r, ms)),
    /** Step the game's clock `n` frames at a time until `ok`; throws, naming `what`, when it never comes. */
    async until(what, ok, n = 2, tries = 900, real = 4) {
      for (let i = 0; i < tries; i++) {
        if (ok()) return true;
        window.__clock.beats(n, STEP);
        await L.rest(real);
      }
      throw new Error(`never came: ${what}; at ${L.at()}, on top: ${L.top()?.className ?? 'nothing'}`);
    },
    /** Where the game is; a page without `?bot` has no `__game` to ask. */
    at: () => window.__game?.state ?? (shown('#title') ? 'title' : shown('#results') ? 'results' : 'race'),
    top: () => [...document.querySelectorAll('.overlay')].filter((e) => !e.classList.contains('hidden')).at(-1),
    page: () => [...document.querySelectorAll('.overlay.subpage')].at(-1),
    click(s, within = document) {
      const b = one(s, within ?? document);
      if (!b || b.disabled) return false;
      b.click();
      return true;
    },
    must(s, within) {
      if (!L.click(s, within)) throw new Error(`no ${s} to press; at ${L.at()}, on top: ${L.top()?.className}`);
    },
    title: () => L.at() === 'title' && shown('#title') && !L.page() && !one('.launch'),
    results: () => L.at() === 'results' && shown('#results'),
    racing: () => window.__game.state === 'race' && !!window.__game.world && window.__game.world.countdown <= 0,
    /** The race on the road, ridden by the bot, to its card. */
    async finish() {
      await L.until('racing', L.racing, 10);
      await L.until('results', L.results, 30, 900, 1);
      window.__clock.beats(40, STEP);
    },
    /** What a frame costs in script, in real ms: the middle of the next `n` frames of a race. */
    async cost(n = 240) {
      await L.until('racing', L.racing, 10);
      const took = [];
      for (let i = 0; i < n; i++) {
        const from = now();
        window.__clock.beat(1000 / 60);
        took.push(now() - from);
        if (i % 10 === 9) await L.rest(4);
      }
      took.sort((x, y) => x - y);
      return +took[n >> 1].toFixed(3);
    },
    async home() {
      const h = one('#results .home');
      const d = h?.closest('details');
      if (d) d.open = true;
      L.must('#results .home');
      await L.until('the title', L.title);
    },
    /** Off every page over the card, by its own way out. */
    async back() {
      for (let i = 0; i < 12 && L.page(); i++) {
        const p = L.page();
        L.must('.back', p);
        await L.until('the page closed', () => L.page() !== p, 1, 200);
      }
      if (!L.shown('#garage')) await L.until('the title', L.title);
    },
    /** The More page (the lobby), and a tile of it. */
    async more(tile) {
      L.must('#titleinfo .morego');
      await L.until('the lobby', () => !!one('.overlay.morepage'));
      if (!tile) return true;
      try {
        await L.until(tile, () => !!one(`.overlay.morepage ${tile}`), 2, 60);
      } catch {
        await L.back();
        return false;
      }
      L.must(tile, one('.overlay.morepage'));
      return true;
    },
    gl() {
      const live = contexts.map((w) => w.deref()).filter((c) => c && !c.isContextLost());
      const sum = (k) => live.reduce((n, c) => n + books.get(c)[k], 0);
      return { contexts: live.length, ...Object.fromEntries([...Object.keys(kinds), 'bytes'].map((k) => [k, sum(k)])) };
    },
    /** With `stacks`: who made what is still on the card, the most first. */
    who: () =>
      contexts
        .map((w) => w.deref())
        .filter(Boolean)
        .flatMap((c) => [...books.get(c).who])
        .filter(([, n]) => n > 0)
        .sort((a, b) => b[1] - a[1]),
    read() {
      const stage = window.__game?.view?.stage;
      const info = stage?.renderer?.info;
      let objects = 0;
      stage?.scene?.traverse(() => objects++);
      const g = L.gl();
      // the shim keeps every socket for a check of its own: only the open ones are the game's
      if (window.__sockets) window.__sockets = window.__sockets.filter((s) => s.readyState <= 1);
      return {
        geometries: info?.memory.geometries ?? 0,
        threeTextures: info?.memory.textures ?? 0,
        shaders: info?.programs?.length ?? 0,
        objects,
        contexts: g.contexts,
        glBuffers: g.buffers,
        glTextures: g.textures,
        glPrograms: g.programs,
        glVaos: g.vaos,
        glFrames: g.framebuffers + g.renderbuffers,
        glKB: Math.round(g.bytes / 1024),
        intervals: ticking.size,
        timeouts: waiting.size,
        animations: document.getAnimations().length,
        sockets: window.__sockets?.length ?? 0,
        save: (localStorage.getItem('dummy-brawl-v1') ?? '').length,
      };
    },
  };
  window.__lp = L;
}

export const gauges = (stacks = false) => `(${inPage})(${stacks})`;

/** Everything the page holds now. What a route has just left behind (a sound fading out, a page sliding off) gets two
 *  real seconds to go, and the garbage is taken out twice. */
export async function weigh(b) {
  for (let i = 0; i < 10; i++) {
    await b.evaluate('__clock.beats(4, 1000 / 30)');
    await sleep(200);
  }
  await b.cdp('Runtime.discardConsoleEntries');
  await b.evaluate('performance.clearResourceTimings(), performance.clearMarks(), performance.clearMeasures()');
  for (let i = 0; i < 2; i++) {
    await b.cdp('HeapProfiler.collectGarbage');
    await sleep(150);
  }
  const { metrics } = await b.cdp('Performance.getMetrics');
  const m = Object.fromEntries(metrics.map((x) => [x.name, x.value]));
  return {
    heapKB: Math.round(m.JSHeapUsedSize / 1024),
    ...sides(await heap(b)),
    nodes: m.Nodes,
    listeners: m.JSEventListeners,
    documents: m.Documents,
    audio: m.AudioHandlers,
    ...(await b.evaluate('__lp.read()')),
  };
}

/** Not judged: the save is the game's to grow, and the heap as a whole has in it the code the browser compiled, which goes
 *  up for as long as something runs for the first time or often enough to be compiled again. Judged is the rest of it. */
const TOLD = ['heapKB', 'codeKB', 'things', 'save'];

/** §3.3.267's rule: once warm, every number of the later half is over every one of the earlier half, by a tenth of a
 *  thing a time (memory: 20 kB a time). `at`: how many times the route had been walked at each sample. */
export function leaks(samples, at) {
  const half = Math.floor(samples.length / 2);
  const out = [];
  for (const k of Object.keys(samples[0])) {
    if (TOLD.includes(k)) continue;
    const v = samples.map((s) => s[k]);
    const early = v.slice(0, half);
    const late = v.slice(-half);
    const per = (v.at(-1) - v[0]) / (at.at(-1) - at[0]);
    const floor = k.endsWith('KB') ? 20 : 0.1;
    if (Math.min(...late) > Math.max(...early) && per >= floor) out.push({ what: k, per: +per.toFixed(2), v });
  }
  return out;
}
