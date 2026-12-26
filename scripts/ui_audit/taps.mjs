// How long one tap on a department's page takes on a slow phone (§3.3.218): the production build in headless Chrome
// with the processor held back four times, the save of a life some hours in (./lives.ts) with money to spend. For
// each tap: the script's own time (the handler, start to end) and then the styles and layout it left to do, the
// median of several; and what the page took to come up. Compare two builds by running it on each.
//
//   npm run build
//   node scripts/ui_audit/taps.mjs dist [--hours 20] [--rate 4] [--only gear,mods] [--json out.json] [--profile 1]

import { execFileSync } from 'node:child_process';
import { writeFileSync } from 'node:fs';
import { resolve } from 'node:path';
import { Browser } from '../smoke/browser.mjs';
import { Checks, MORE } from '../smoke/checks.mjs';
import { toTitle } from '../smoke/veteran.mjs';

/** What is tapped on each page: a name, the buttons it goes round, and how often. */
const TAPS = {
  gear: [
    ['look at a piece', '.gepiece:not(.on)', 12],
    ['enhance', '.geup:not(:disabled)', 8, '.geslot'],
    ['reroll', '.geroll:not(:disabled)', 6],
  ],
  mods: [
    ['look at a thing', '.mdtile:not(.on)', 12],
    ['fit a star', '.mdgo:not(:disabled)', 4, '.mdtile.has'],
  ],
  trophy: [['another class', '[data-cls]:not([aria-pressed=true])', 6]],
  research: [['buy a level', '.rsbuy:not(:disabled)', 12]],
  sponsor: [['swap a contract', '[data-swap]:not(:disabled)', 6]],
  crew: [['look at a member', '.crtile:not(.on)', 12]],
  market: [
    ['buy', '.mkbuy:not(:disabled)', 4],
    ['redraw', '.mkdraw:not(:disabled)', 6],
  ],
  train: [
    ['look at a node', '.trnode[aria-pressed=false]', 12],
    ['train', '[data-learn="1"]', 4],
  ],
  box: [['take one', '[data-pick]', 4, '.boxnext']],
};

/** Runs in the page: go round the buttons `sel` finds, `n` times. A button that asks "sure?" is tapped again, and the
 *  two taps are one. `first`: tapped once before, to get to where the button is. */
async function round(sel, n, first) {
  const page = () => [...document.querySelectorAll('.overlay')].at(-1);
  // the smoke's shim steps `performance.now` by hand: an event is stamped by the browser itself
  const clock = () => new Event('t').timeStamp;
  const rest = () => new Promise((r) => setTimeout(r, 30));
  // a page answers a tap in a task of its own (X06, src/view/patch.ts): here at once, for the time it takes
  const press = (b) => {
    const real = window.setTimeout;
    const put = [];
    window.setTimeout = (f, ms, ...a) => (ms ? real(f, ms, ...a) : put.push(() => f(...a)));
    b.click();
    window.setTimeout = real;
    for (const f of put) f();
  };
  const script = [];
  const layout = [];
  const nodes = [];
  for (let i = 0; i < n; i++) {
    if (first && !page().querySelector(sel)) page().querySelector(first)?.click();
    await rest();
    const all = [...page().querySelectorAll(sel)];
    if (!all.length) break;
    const b = all[(i * 7) % all.length];
    b.focus({ preventScroll: true });
    page().offsetHeight;
    let made = 0;
    const seen = new MutationObserver((l) => {
      for (const m of l) made += m.addedNodes.length;
    });
    seen.observe(page(), { childList: true, subtree: true });
    let t = clock();
    press(b);
    let took = clock() - t;
    if (b.isConnected && b.classList.contains('sure')) {
      await new Promise((r) => setTimeout(r, 450));
      t = clock();
      // the shim's clock stands still meanwhile, and a second tap this soon would pass for a slip (src/view/lab/sure.ts)
      const now = performance.now;
      const say = (value) => Object.defineProperty(performance, 'now', { value, configurable: true });
      say(() => now.call(performance) + 1000);
      press(b);
      say(now);
      took += clock() - t;
    }
    script.push(took);
    t = clock();
    page().offsetHeight;
    layout.push(clock() - t);
    await rest();
    seen.disconnect();
    nodes.push(made);
  }
  const mid = (l) => [...l].sort((a, b) => a - b)[Math.floor(l.length / 2)] ?? null;
  return { n: script.length, script: mid(script), layout: mid(layout), added: mid(nodes) };
}

const [dist, ...rest] = process.argv.slice(2);
if (!dist) {
  console.error('usage: node scripts/ui_audit/taps.mjs <dist> [--hours 20] [--rate 4] [--only gear] [--json out.json]');
  process.exit(2);
}
const flag = (k) => (rest.includes(`--${k}`) ? rest[rest.indexOf(`--${k}`) + 1] : '');
const hours = flag('hours') || '20';
const rate = Number(flag('rate') || 4);
const lives = ['--import', 'tsx', 'scripts/ui_audit/lives.ts', hours];
const [save] = Object.values(JSON.parse(execFileSync(process.execPath, lives, { maxBuffer: 1e8 })));
save.cash = 1e9;
save.lab.core.data = 1e7;
// something left to raise: the slots near the start, and every training point back in hand
save.lab.gear.lv = save.lab.gear.lv.map((n) => Math.min(n, 5));
delete save.lab.train;
const only = flag('only') ? flag('only').split(',') : Object.keys(TAPS);

const b = new Browser(resolve(dist), 384, 636);
const c = new Checks(b, '');
c.mark = (name, ok, why = '') => ok || console.log(`  BAD ${name} ${why}`);
const PAGE = `[...document.querySelectorAll('.overlay')].at(-1)`;
const out = {};
/** Where a round's time went, the ten functions that kept it longest (a build has short names; the browser's own say
 *  what they are). */
function costly({ nodes, samples, timeDeltas }) {
  const by = new Map(nodes.map((n) => [n.id, n]));
  const cost = new Map();
  samples.forEach((id, i) => {
    const f = by.get(id).callFrame;
    if (/^\((idle|root)/.test(f.functionName)) return;
    const key = `${f.functionName || '?'} ${f.url.split('/').at(-1)}:${f.columnNumber}`;
    cost.set(key, (cost.get(key) ?? 0) + timeDeltas[i] / 1000);
  });
  const top = [...cost].sort((a, b) => b[1] - a[1]).slice(0, 10);
  for (const [k, n] of top) console.log(`      ${n.toFixed(0).padStart(6)} ms  ${k}`);
}
const ms = (n) => (n === null ? '-' : n.toFixed(1)).padStart(8);
try {
  await b.start();
  for (const id of only) {
    // a fresh load each: a page's pictures and words are then as cold as on a first visit
    const up =
      (await toTitle(b, c, id, JSON.stringify(save), 'bot&lang=en&len=500', { w: 384, h: 636 })) &&
      (await c.click('#titleinfo .morego')) &&
      (await c.until(`!!(${MORE})`)) &&
      (await c.click(`.dept[data-dept="${id}"]`, MORE)) &&
      (await c.until(`${PAGE}.matches('.signpage')`));
    if (!up) {
      console.log(`${id}: never opened`);
      process.exitCode = 1;
      continue;
    }
    await b.cdp('Performance.enable');
    await b.cdp('Emulation.setCPUThrottlingRate', { rate });
    if (flag('profile')) await b.cdp('Profiler.enable');
    const metric = async () =>
      Object.fromEntries((await b.cdp('Performance.getMetrics')).metrics.map((m) => [m.name, m.value * 1000]));
    // the sign's button opens the page: its longest blocks, frames included
    await b.evaluate(
      `(() => { window.__long = []; new PerformanceObserver((l) => { for (const e of l.getEntries()) window.__long.push(Math.round(e.duration)); }).observe({ type: 'longtask' }); return true; })()`,
    );
    const was = await metric();
    await c.click('button.primary', PAGE);
    await c.until(`!${PAGE}.matches('.signpage, .morepage') && !!${PAGE}.querySelector('.card')`);
    for (let i = 0; i < 30; i++) {
      await c.beats(4);
      await new Promise((r) => setTimeout(r, 30));
    }
    const now = await metric();
    const long = await b.evaluate('window.__long.sort((a, b) => b - a).slice(0, 4)');
    out[id] = { open: now.ScriptDuration - was.ScriptDuration, long };
    console.log(`${id.padEnd(10)}open: script ${ms(out[id].open)} ms, longest blocks ${long.join(' ')}`);
    for (const [name, sel, n, first] of TAPS[id]) {
      if (flag('profile')) await b.cdp('Profiler.start');
      const got = await b.evaluate(`(${round})(${JSON.stringify(sel)}, ${n}, ${JSON.stringify(first ?? '')})`);
      if (flag('profile')) costly((await b.cdp('Profiler.stop')).profile);
      out[id][name] = got;
      console.log(
        `  ${name.padEnd(18)}${ms(got.script)} ms script ${ms(got.layout)} ms layout  ${String(got.added ?? '-').padStart(4)} nodes put in  (${got.n})`,
      );
    }
    await b.cdp('Emulation.setCPUThrottlingRate', { rate: 1 });
  }
} finally {
  await b.quit();
}
if (flag('json')) writeFileSync(flag('json'), JSON.stringify(out, null, 1));
