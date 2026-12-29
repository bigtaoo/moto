// §3.3.267: the built game played for hours in one page, to see whether anything keeps growing: the memory, what is on
// the graphics card, the page's parts, the timers, the sound, the sockets, the time a frame takes. Not in CI.
//
//   node scripts/longplay.mjs <dist> [--only again,lab] [--turns 4] [--out file.json] [--jobs 4]
//        --who        also say who made what is still on the card at the end (slow)
//        --heap       also say what the JS heap has more of at the end than after the warm-up
//        --show       print every sample, not only what grows
//
// Each way through the game (longplay/routes.mjs) has a browser of its own. It is walked for a warm-up, then a sample is
// taken after every full turn of what changes on the way, and what is higher in every one of the later samples than in
// all of the earlier ones is a leak (`leaks` in longplay/gauges.mjs). The clock is the smoke test's: frames are stepped
// by hand, as fast as they can be drawn.

import { writeFileSync } from 'node:fs';
import { resolve } from 'node:path';
import { Browser } from './smoke/browser.mjs';
import { gauges, leaks, weigh } from './longplay/gauges.mjs';
import { heap, heavier } from './longplay/heap.mjs';
import { ROUTES, helpers, lap } from './longplay/routes.mjs';

const args = process.argv.slice(2);
const flag = (k) => (args.includes(`--${k}`) ? (args[args.indexOf(`--${k}`) + 1] ?? '') : '');
const has = (k) => args.includes(`--${k}`);
const DIST = resolve(args[0] ?? 'dist');
const names = flag('only') ? flag('only').split(',') : Object.keys(ROUTES);

async function walk(name) {
  const r = ROUTES[name];
  const turns = Number(flag('turns')) || r.turns;
  const b = new Browser(DIST, 1280, 720);
  const out = { name, per: r.per, at: [], samples: [], took: 0, errors: [] };
  const from = Date.now();
  let i = 0;
  try {
    await b.start();
    await b.cdp('Performance.enable');
    await b.cdp('Page.addScriptToEvaluateOnNewDocument', { source: gauges(has('who')) });
    const extra = r.setup ? await r.setup() : null;
    out.stop = extra?.stop;
    await b.open(r.query + (extra?.query ?? ''), JSON.stringify(r.save));
    await boot(b);
    await b.evaluate(helpers);
    // a real tap, on nothing: the browser lets a page play its sounds only after one
    for (const type of ['mousePressed', 'mouseReleased'])
      await b.cdp('Input.dispatchMouseEvent', { type, x: 3, y: 360, button: 'left', clickCount: 1 });
    if (!r.plain) await b.evaluate('__lp.finish().then(() => __lp.home())'); // the bot rides at once
    if (name === 'again') await b.evaluate(`__lp.must('#title .primary')`);
    const one = async () => {
      await b.evaluate(lap(r.once, i));
      i++;
    };
    for (let k = 0; k < r.warm * r.turn; k++) await one();
    const start = has('heap') ? await heap(b) : null;
    for (let s = 0; s <= turns; s++) {
      if (s) for (let k = 0; k < r.turn; k++) await one();
      out.at.push(i);
      out.samples.push(await weigh(b));
      const last = out.samples.at(-1);
      console.log(
        `${name.padEnd(7)} ${String(i).padStart(4)}  heap ${last.heapKB} kB  nodes ${last.nodes}  buffers ${last.glBuffers}`,
      );
    }
    if (start) out.heap = heavier(start, await heap(b));
    out.costs = await b.evaluate('__lp.costs');
    out.played = Math.round((await b.evaluate('__clock.t')) / 60000);
    out.replays = await b.evaluate('__lp.replays');
    if (has('who')) out.who = await b.evaluate('__lp.who().slice(0, 40)');
  } catch (e) {
    out.errors.push(`time ${i}: ${e.message.split('\n').slice(0, 3).join(' | ')}`);
  } finally {
    out.errors.push(...b.errors);
    await b.quit();
    await out.stop?.();
  }
  out.took = Math.round((Date.now() - from) / 1000);
  out.leaks = out.samples.length > 5 ? leaks(out.samples, out.at) : null;
  return out;
}

/** The race behind the title is there, or, without the bot, the title with its buttons. */
const READY = `!!window.__lp && (window.__game ? !!__game.world : __lp.title() && !!document.querySelector('#titleinfo .morego'))`;

async function boot(b) {
  const from = Date.now();
  while (Date.now() - from < 60000) {
    if (await b.evaluate(READY).catch(() => false)) return;
    await b.evaluate('window.__clock && __clock.beats(2, 1000 / 60)').catch(() => {});
    await new Promise((r) => setTimeout(r, 50));
  }
  throw new Error('the game never booted');
}

const todo = [...names];
const done = [];
const jobs = Number(flag('jobs')) || 4;
await Promise.all(
  Array.from({ length: Math.min(jobs, todo.length) }, async () => {
    for (let n = todo.shift(); n; n = todo.shift()) done.push(await walk(n));
  }),
);
done.sort((a, b) => names.indexOf(a.name) - names.indexOf(b.name));
let bad = 0;
for (const o of done) {
  const grown = o.leaks?.map((l) => `${l.what} +${l.per} a time [${l.v.join(' ')}]`) ?? ['too few samples to tell'];
  if (grown.length || o.errors.length) bad++;
  console.log(
    `\n${grown.length || o.errors.length ? 'BAD' : 'ok '} ${o.name}: ${o.per}, ${o.at.at(-1) ?? 0} times in ${o.took} s`,
  );
  if (o.played) console.log(`    minutes on the game's clock: ${o.played}`);
  if (o.costs) console.log(`    ms of script a frame, the same race every turn: ${o.costs.join(' ')}`);
  if (o.replays !== undefined) console.log(`    best moments shown: ${o.replays}`);
  for (const g of grown) console.log(`    grows: ${g}`);
  for (const e of o.errors.slice(0, 10)) console.log(`    error: ${e}`);
  if (has('show'))
    for (const k of Object.keys(o.samples[0] ?? {}))
      console.log(`    ${k.padEnd(14)} ${o.samples.map((s) => s[k]).join(' ')}`);
  for (const [what, n, size] of [...(o.heap?.kinds ?? []), ...(o.heap?.rows ?? [])])
    console.log(`    ${(size / 1024).toFixed(1).padStart(8)} kB ${String(n).padStart(6)} × ${what}`);
  for (const [who, n] of o.who ?? []) console.log(`    ${n} × ${who}`);
}
if (flag('out')) writeFileSync(flag('out'), JSON.stringify(done, null, 1));
process.exit(bad ? 1 : 0);
