// §3.3.265: the runs ./check.mjs makes in WebKit besides the smoke test's. Most are Firefox's, as they are
// (scripts/firefox/own.mjs); what follows is what Safari's engine has its own say in.

import { readFileSync } from 'node:fs';
import { build } from 'esbuild';
import { OWN as THEIRS } from '../firefox/own.mjs';
import { MORE, RACING, RESULTS, SHOWN, SUBPAGE, TITLE } from '../smoke/checks.mjs';
import { VETERAN } from '../smoke/shim.mjs';
import { QUERY } from '../smoke/veteran.mjs';

/** The bot's race of src/sim/world.test.ts, run by this engine: the same hashes, or two players in one online race see
 *  two races. */
async function golden(b, c) {
  const test = readFileSync('src/sim/world.test.ts', 'utf8');
  const pick = (re) => re.exec(test)[1];
  const { outputFiles } = await build({
    stdin: {
      contents: `import { World } from './world'; import { botInput } from './bot'; import { hashState } from './hash';
        import { SIM_VERSION, TICK_HZ } from './config';
        const w = new World(${pick(/const OPTS: WorldOpts = (\{[\s\S]*?\});/)}); let mid = '';
        while (!w.over && w.tick < 400 * TICK_HZ) { botInput(w); w.step(); w.events.length = 0;
          if (w.tick === 60 * TICK_HZ) mid = hashState(w); }
        globalThis.__golden = { version: SIM_VERSION, mid, end: hashState(w), endTick: w.tick };`,
      resolveDir: 'src/sim',
      loader: 'ts',
    },
    bundle: true,
    write: false,
    format: 'iife',
  });
  await b.go('/blank');
  await b.evaluate(`${outputFiles[0].text}; 0`);
  const got = await b.evaluate('__golden');
  const want = Object.fromEntries(
    [...pick(/const GOLDEN = \{(.*?)\};/).matchAll(/(\w+): '?(\w+)'?/g)].map(([, k, v]) => [k, v]),
  );
  for (const k of ['version', 'mid', 'end', 'endTick'])
    c.mark(`golden: ${k}`, !!want[k] && String(got[k]) === want[k], `${got[k]}, ${want[k]} in Node`);
}

/** An engine that has no Web Audio at all, as this build is: every press asks for the sound anew and is let down. */
async function silent(b, c) {
  await b.open(QUERY, VETERAN);
  await c.fact('silent: this build has no AudioContext', `typeof AudioContext === 'undefined'`);
  if (!(await c.booted('silent'))) return;
  await b.tap('canvas');
  await b.key('ArrowLeft', true);
  await c.beats(30);
  await b.key('ArrowLeft', false);
  if ((await c.raceToResults('silent')) && (await c.resultsHome('silent'))) {
    await c.press('silent: settings', '#titleinfo .optsgo');
    if (!(await c.reach('silent: settings open', SHOWN('#paused')))) return;
    // the sound's own controls, on the second page: both to one end and back to the middle
    await c.press('silent: more settings', '#paused [data-a=more]');
    const BOTH = `document.querySelectorAll('#paused .vol input').length === 2`;
    if (!(await c.reach('silent: the volumes', BOTH))) return;
    await b.evaluate(`for (const e of document.querySelectorAll('#paused .vol input')) for (const v of ['0', '5']) {
      e.value = v; e.dispatchEvent(new Event('input', { bubbles: true })); e.dispatchEvent(new Event('change', { bubbles: true })); }`);
    await c.press('silent: and back', '#paused [data-a=back]');
    await c.press('silent: more settings again', '#paused [data-a=more]');
    const HALF = `[...document.querySelectorAll('#paused .vol input')].map((e) => e.value).join() === '5,5'`;
    await c.reach('silent: the volumes are kept', HALF);
    await c.press('silent: back again', '#paused [data-a=back]');
    await c.reach('silent: the first page', `!!document.querySelector('#paused [data-a=resume]')`);
    await c.press('silent: settings close', '#paused [data-a=resume]');
    await c.reach('silent: and closed', `${TITLE} && !(${SHOWN('#paused')})`);
  }
}

/** An iPhone's edges, CSS pixels: the notch or island, the home bar, held either way up. */
const PHONES = {
  upright: { w: 390, h: 844, top: 47, right: 0, bottom: 34, left: 0 },
  sideways: { w: 844, h: 390, top: 0, right: 47, bottom: 21, left: 47 },
};
/** The browser here has no notch, so the style sheets are served with the numbers in place of its variables. */
const notch = (p) => (css) => css.replace(/env\(safe-area-inset-(\w+)(?:,[^)]*)?\)/g, (_, side) => `${p[side]}px`);

/** What a finger could press in `root` and does not get: under the notch or the home bar, or under something else, with
 *  the page scrolled to where it is best placed. */
const FAR = (root, p) => `(() => {
  const root = ${root}; if (!root) return ['nothing there'];
  const bad = [];
  for (const e of root.querySelectorAll('button, a[href], select, input, [role=button]')) {
    if (!e.checkVisibility({ opacityProperty: true, visibilityProperty: true }) || e.disabled) continue;
    e.scrollIntoView({ block: 'center', inline: 'center' });
    const r = e.getBoundingClientRect(); if (!r.width || !r.height) continue;
    const name = (e.className || e.id || e.tagName) + ' "' + (e.innerText ?? '').trim().slice(0, 20) + '"';
    const [x, y] = [r.left + r.width / 2, r.top + r.height / 2];
    if (r.top < ${p.top} - 1 || r.left < ${p.left} - 1 || r.right > ${p.w - p.right} + 1 || r.bottom > ${p.h - p.bottom} + 1)
      bad.push(name + ' at ' + [r.left, r.top, r.right, r.bottom].map(Math.round));
    const hit = document.elementFromPoint(x, y);
    if (!hit || !(e.contains(hit) || hit.contains(e))) bad.push(name + ' is under ' + (hit?.className || hit?.id || hit?.tagName));
  }
  return bad;
})()`;
const LAST = `[...document.querySelectorAll('.overlay')].filter((e) => e.checkVisibility()).at(-1)`;

/** A phone with a notch and a home bar: every button of the main screens clear of both, and the way through them by
 *  finger. */
const phone = (way) => async (b, c) => {
  const p = PHONES[way];
  b.restyle = notch(p);
  const name = (s) => `${way}: ${s}`;
  const clear = async (s, root) => {
    await b.evaluate(`document.getAnimations().forEach((a) => { try { a.finish(); } catch {} })`);
    const bad = await b.evaluate(FAR(root, p));
    c.mark(name(`${s}, every button clear of the edges`), !bad.length, bad.slice(0, 8).join(' | '));
  };
  const finger = async (s, sel, then) => {
    c.mark(name(`${s}: tapped`), await b.tap(sel));
    return c.reach(name(s), then, { n: 6, tries: 300, real: 10 });
  };
  await b.open(`${QUERY}&fakeads`, VETERAN); // the store is there where something is sold
  await c.fact(name('a finger is what points'), `matchMedia('(pointer: coarse)').matches`);
  if (!(await c.booted(way))) return;
  if (!(await c.reach(name('racing'), RACING, { n: 10, tries: 300 }))) return;
  await clear('the race', `document.querySelector('#hud')`);
  if (await finger('the pause', '#hud .pausebtn', SHOWN('#paused'))) {
    await clear('the pause', `document.querySelector('#paused')`);
    await finger('on with the race', '#paused [data-a=resume]', `!(${SHOWN('#paused')})`);
  }
  if (!(await c.raceToResults(way))) return;
  await c.beats(200);
  await clear('the results', `document.querySelector('#results')`);
  if (await finger('the garage', '#results .garagego', SHOWN('#garage'))) {
    await clear('the garage', `document.querySelector('#garage')`);
    await finger('back to the results', '#garage .gback', RESULTS);
  }
  if (!(await c.resultsHome(way))) return;
  await clear('the title', `document.querySelector('#title')`);
  for (const [s, door, there, back] of [
    ['the store', '#titleinfo .storego', SUBPAGE, '.overlay.subpage:not(.morepage) .back'],
    ['the settings', '#titleinfo .optsgo', SHOWN('#paused'), '#paused [data-a=resume]'],
    ['the lobby', '#titleinfo .morego', `!!(${MORE})`, '.overlay.morepage .back'],
  ]) {
    if (!(await finger(s, door, there))) continue;
    await c.beats(30);
    await clear(s, s === 'the settings' ? `document.querySelector('#paused')` : LAST);
    if (s === 'the lobby' && (await finger('the profile', '.overlay.morepage .profgo', SUBPAGE))) {
      await c.beats(30);
      await clear('the profile', LAST);
      await finger('the profile, and back', '.overlay.subpage:not(.morepage) .back', `!(${SUBPAGE})`);
    }
    await finger(`${s}, and back`, back, `${TITLE} && !(${SHOWN('#paused')}) && !(${MORE})`);
  }
  await finger('a race', '#title button', `__game.state === 'race'`);
};

const { sound: _, ...theirs } = THEIRS; // there is none in this build
export const OWN = { ...theirs, silent, golden, upright: phone('upright'), sideways: phone('sideways') };

/** What a run's browser is to be. */
export const LIKE = {
  denied: { denied: true },
  upright: { w: 390, h: 844, phone: true },
  sideways: { w: 844, h: 390, phone: true },
  portrait: { phone: true },
};
