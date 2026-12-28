// The race HUD's own ruler (U04, §3.3.152). measure.mjs reads the HUD as one screen among 30; this reads
// the things the HUD card is judged on, at the countdown and a few seconds into the race:
//  - `centre`: what shows inside the middle 40% x 40% of the page (the road ahead), by name;
//  - `plates`: border width and corner radius of the top bar's plates and round signs;
//  - `ring` (§3.3.254): the brake's word on its round sign, and the room inside the sign's white inner ring; the speed's
//    unit on its own sign, whose red ring closes in under the number;
//  - `banner` (§3.3.263): the longest of the big words over the road (a knock-out, a bill paid, somebody landing on
//    you) against the green division plate, which stays up all race: how far one lies on the other;
//  - `font`: the smallest text that shows, and `buttons`: the short side of every button;
//  - with --dump, every HUD element's box and computed style, for a before/after diff (`--diff a b`).
// With --png it also saves a picture of each moment, and --races 2 rides on into the next race, taking a
// picture every --every beats (the headless playtest: the page's clock is the smoke test's fake one).
//
//   node scripts/ui_audit/hud.mjs dist <outdir> [--lang de,zh] [--view 384x636] [--dump] [--png] [--races 2] [--worst]
//   node scripts/ui_audit/hud.mjs --diff <outdir-a>/hud.json <outdir-b>/hud.json

import { mkdirSync, readFileSync, writeFileSync } from 'node:fs';
import { join, resolve } from 'node:path';
import { sleep } from '../smoke/browser.mjs';
import { Checks, RACING, RESULTS } from '../smoke/checks.mjs';
import { CURRENT } from '../smoke/shim.mjs';
import { ShotBrowser, VIEWS } from './session.mjs';

/** Runs in the page, sent as its own source: it may use nothing from this file. */
export function hudProbe(dump) {
  const W = innerWidth;
  const H = innerHeight;
  const hud = document.getElementById('hud');
  const els = [...hud.querySelectorAll('*'), ...document.querySelectorAll('.mutebtn, .mutebtn *')];
  const shows = (el) => {
    if (!el.getClientRects().length) return false;
    for (let e = el; e && e !== document.documentElement; e = e.parentElement) {
      const cs = getComputedStyle(e);
      if (cs.display === 'none' || cs.visibility === 'hidden' || Number(cs.opacity) < 0.05) return false;
    }
    return true;
  };
  const cls = (e) => (e.getAttribute('class') || '').trim().split(/\s+/).filter(Boolean);
  const name = (el) => {
    const parts = [];
    for (let e = el; e && e !== hud && e !== document.body; e = e.parentElement)
      parts.unshift(cls(e)[0] || e.tagName.toLowerCase());
    return parts.join('>');
  };
  const own = (el) =>
    [...el.childNodes]
      .filter((n) => n.nodeType === 3)
      .map((n) => n.textContent)
      .join('')
      .trim();
  const paints = (el) => {
    const cs = getComputedStyle(el);
    return (
      el instanceof SVGSVGElement ||
      own(el) !== '' ||
      cs.backgroundImage !== 'none' ||
      !/rgba\(\d+, \d+, \d+, 0\)|transparent/.test(cs.backgroundColor) ||
      Number.parseFloat(cs.borderTopWidth) > 0
    );
  };
  const box = (r) => ({ x: Math.round(r.left), y: Math.round(r.top), w: Math.round(r.width), h: Math.round(r.height) });
  const c = { left: 0.3 * W, right: 0.7 * W, top: 0.3 * H, bottom: 0.7 * H };
  const centre = new Set();
  let font = null;
  const buttons = [];
  for (const el of els) {
    if (el instanceof SVGElement && !(el instanceof SVGSVGElement)) continue;
    if (!shows(el)) continue;
    const r = el.getBoundingClientRect();
    if (paints(el) && r.right > c.left && r.left < c.right && r.bottom > c.top && r.top < c.bottom)
      centre.add(name(el));
    const t = own(el);
    if (t) {
      const px = Number.parseFloat(getComputedStyle(el).fontSize);
      if (!font || px < font.px) font = { px, text: t.slice(0, 20), at: name(el) };
    }
    if (el.matches('button, [role=button], .slap, .brakebtn'))
      buttons.push({ at: name(el), ...box(r), short: Math.round(Math.min(r.width, r.height)) });
  }
  // text cut off by its own box (a word wider than a round sign, a figure clipped by its plate)
  const clipped = [];
  for (const el of els) {
    if (el instanceof SVGElement || !shows(el) || !own(el)) continue;
    if (el.scrollWidth > el.clientWidth + 1 && getComputedStyle(el).overflowX !== 'visible')
      clipped.push(`${name(el)} ${el.scrollWidth}>${el.clientWidth}`);
  }
  // the top row: the pause button must stay whole and round, on the screen
  const pause = hud.querySelector('.top .pausebtn')?.getBoundingClientRect();
  const row = pause
    ? { pause: [Math.round(pause.width), Math.round(pause.height)], right: Math.round(W - pause.right) }
    : null;
  const plates = {};
  for (const sel of ['.place b', '.place span', '.hp i', '.cash', '.mutebtn', '.top .pausebtn']) {
    const el = (sel === '.mutebtn' ? document : hud).querySelector(sel);
    if (!el || !shows(el)) continue;
    // the place is a diamond: the plate is the number's turned ::before (U04)
    const cs = getComputedStyle(el, sel === '.place b' ? '::before' : null);
    plates[sel] = { border: cs.borderTopWidth, radius: cs.borderTopLeftRadius, ...box(el.getBoundingClientRect()) };
  }
  // a round sign clips nothing at its middle, so a word too long for it lies on the white ring (3.5 px in, and one
  // clear pixel more)
  const sign = document.querySelector('#hud .brakebtn');
  let ring = null;
  if (sign && shows(sign) && own(sign)) {
    const range = document.createRange();
    range.selectNodeContents(sign);
    ring = { word: own(sign), w: range.getBoundingClientRect().width, room: sign.clientWidth - 9 };
  }
  const disc = document.querySelector('#hud .speedo');
  let unit = null;
  if (disc && shows(disc)) {
    const q = disc.getBoundingClientRect();
    const range = document.createRange();
    range.selectNodeContents(disc.querySelector('span'));
    const r = range.getBoundingClientRect();
    // the letters' own height is about 0.7 of the font's 11 px: how far their outer corner is from the middle
    const far = Math.hypot(r.width / 2, Math.abs((r.top + r.bottom) / 2 - q.top - q.height / 2) + 11 * 0.35);
    unit = { word: range.toString(), far, room: disc.clientWidth / 2 };
  }
  const out = { W, H, centre: [...centre].sort(), font, buttons, plates, clipped, row, ring, unit };
  if (dump) {
    const seenAt = new Map();
    out.dump = {};
    for (const el of els) {
      const n = name(el);
      const k = `${n}#${seenAt.get(n) ?? 0}`;
      seenAt.set(n, (seenAt.get(n) ?? 0) + 1);
      const cs = getComputedStyle(el);
      const style = {};
      for (let i = 0; i < cs.length; i++) style[cs[i]] = cs.getPropertyValue(cs[i]);
      for (const p of ['::before', '::after']) {
        const ps = getComputedStyle(el, p);
        if (ps.content !== 'none' && ps.content !== 'normal')
          for (let i = 0; i < ps.length; i++) style[`${p}${ps[i]}`] = ps.getPropertyValue(ps[i]);
      }
      out.dump[k] = { box: box(el.getBoundingClientRect()), style };
    }
  }
  return out;
}

/** In the page: the big words put up as hud.ts's flash() does, at rest; how much of the division plate they cover. */
function banner(text) {
  const el = document.querySelector('#hud .banner');
  el.textContent = text;
  el.className = 'banner show ko';
  for (const a of el.getAnimations()) {
    a.pause();
    a.currentTime = 500;
  }
  const range = document.createRange();
  range.selectNodeContents(el);
  const [w, p] = [range, document.querySelector('#hud .league')].map((e) => e.getBoundingClientRect());
  // the letters themselves: the line's box starts a third of their height above them
  const pen = document.createElement('canvas').getContext('2d');
  pen.font = getComputedStyle(el).font;
  const ink = pen.measureText(text);
  const top = w.top + ink.fontBoundingBoxAscent - ink.actualBoundingBoxAscent;
  const over = Math.min(w.bottom, p.bottom) - Math.max(top, p.top);
  const beside = w.right <= p.left || w.left >= p.right;
  return {
    text,
    words: [top, w.bottom].map(Math.round),
    plate: [p.top, p.bottom].map(Math.round),
    over: beside ? 0 : Math.max(0, Math.round(over)),
  };
}

/** Elements that ride the race (rivals, tags, call-outs): their place differs run to run. */
const MOVES = /(^|>)(dot|tag|pop|labels|fill)\b|>svg|>path/;

function diff(a, b) {
  const A = JSON.parse(readFileSync(a, 'utf8'));
  const B = JSON.parse(readFileSync(b, 'utf8'));
  let n = 0;
  for (const [k, ra] of Object.entries(A)) {
    const rb = B[k];
    if (!rb) {
      console.log(`only in a: ${k}`);
      continue;
    }
    for (const [el, ea] of Object.entries(ra.dump ?? {})) {
      const eb = rb.dump?.[el];
      if (!eb) {
        console.log(`${k} ${el}: only in a`);
        n++;
        continue;
      }
      const moves = MOVES.test(el);
      if (!moves && JSON.stringify(ea.box) !== JSON.stringify(eb.box)) {
        console.log(`${k} ${el} box ${JSON.stringify(ea.box)} -> ${JSON.stringify(eb.box)}`);
        n++;
      }
      for (const [p, v] of Object.entries(ea.style)) {
        if (eb.style[p] === v) continue;
        if (moves && /transform|translate|opacity|width|height|inset|left|top|right|bottom|origin/.test(p)) continue;
        console.log(`${k} ${el} ${p}: ${v} -> ${eb.style[p]}`);
        n++;
      }
    }
    for (const el of Object.keys(rb.dump ?? {})) if (!ra.dump?.[el]) console.log(`${k} ${el}: only in b`);
  }
  console.log(`${n} differences`);
}

const argv = process.argv.slice(2);
const flag = (name) => {
  const i = argv.indexOf(`--${name}`);
  return i < 0 ? '' : (argv[i + 1] ?? '');
};
if (argv[0] === '--diff') {
  diff(argv[1], argv[2]);
  process.exit(0);
}
if (argv.length < 2 || argv[0].startsWith('--')) {
  console.error(
    'usage: node scripts/ui_audit/hud.mjs <dist> <outdir> [--lang de,zh] [--view WxH,...] [--dump] [--png] [--races 2] [--every 600]',
  );
  process.exit(2);
}
const DIST = resolve(argv[0]);
const OUT = resolve(argv[1]);
const LANGS = (flag('lang') || 'de,zh').split(',');
const SIZES = (flag('view') || VIEWS.map((v) => `${v.w}x${v.h}`).join(',')).split(',');
const DUMP = argv.includes('--dump');
const PNG = argv.includes('--png');
const RACES = Number(flag('races') || 1);
const EVERY = Number(flag('every') || 600);
const WORST_ROW = argv.includes('--worst');
// mid-cup, the smoke test's save in today's format (as scripts/ui_audit/flow.mjs's MAIN)
const MAIN = JSON.stringify({ ...JSON.parse(CURRENT), cup: { race: 1, pts: [8, 10, 6, 5, 4, 3, 2, 1] } });
mkdirSync(OUT, { recursive: true });
/** The longest big words of a language, filled in. */
async function longest(lang) {
  const words = Object.values(await import(`../../src/i18n/${lang}.ts`))[0];
  const all = ['firstKo', 'grudgeSettled', 'landedOn', 'caught'].map((k) =>
    words[k].replace('{name}', 'Crumple').replace('{n}', '1,240'),
  );
  return all.sort((x, y) => y.length - x.length)[0];
}

const b = new ShotBrowser(DIST, 1280, 720);
const c = new Checks(b, '');
const rows = {};
const FREEZE = `document.getAnimations().forEach((a) => { a.pause(); a.currentTime = 300; })`;

async function picture(name) {
  const { data } = await b.cdp('Page.captureScreenshot', { format: 'png', fromSurface: true });
  writeFileSync(join(OUT, `${name}.png`), Buffer.from(data, 'base64'));
}

async function moment(tag, at) {
  await b.evaluate('document.fonts.ready.then(() => true)').catch(() => false);
  await sleep(300);
  if (PNG) await picture(`${tag}_${at}`);
  if (DUMP) await b.evaluate(FREEZE);
  const m = await b.evaluate(`(${hudProbe})(${DUMP})`);
  rows[`${tag} ${at}`] = m;
  const pl = Object.entries(m.plates)
    .map(([k, v]) => `${k} ${v.border}/${v.radius}`)
    .join(', ');
  const small = m.buttons.filter((x) => x.short < 44).map((x) => `${x.at} ${x.short}`);
  console.log(
    `${tag} ${at}: font ${m.font ? `${m.font.px} "${m.font.text}" (${m.font.at})` : '-'}; small buttons ${small.join(', ') || 'none'}`,
  );
  console.log(`   centre: ${m.centre.join(', ') || '-'}`);
  console.log(`   plates: ${pl}`);
  console.log(
    `   clipped: ${m.clipped.join(', ') || '-'}; pause ${m.row ? `${m.row.pause.join('x')}, ${m.row.right}px from the right` : '-'}`,
  );
  if (m.ring)
    console.log(
      `   brake: ${m.ring.word} ${m.ring.w.toFixed(1)} of ${m.ring.room}${m.ring.w > m.ring.room ? '  ON THE RING' : ''}`,
    );
  if (m.unit)
    console.log(
      `   speed: ${m.unit.word} ${m.unit.far.toFixed(1)} of ${m.unit.room}${m.unit.far > m.unit.room ? '  ON THE RING' : ''}`,
    );
}

// --worst: the widest top row the game can draw -- nine health pips, a seven-figure balance, a chase target
const WORST = `(() => {
  const h = document.querySelector('#hud .hp'); h.innerHTML = '<i class="on"></i>'.repeat(9);
  document.querySelector('#hud .cash').textContent = '$9,876,543';
  const p = document.querySelector('#hud .place'); p.insertAdjacentHTML('afterbegin', document.querySelector('#hud .inc .ic').outerHTML);
  return true;
})()`;

try {
  await b.start();
  for (const lang of LANGS) {
    // a size not in VIEWS is a phone (dsf 2, touch): --view 360x640,320x568
    const views = SIZES.map(
      (z) =>
        VIEWS.find((v) => `${v.w}x${v.h}` === z) ?? { w: +z.split('x')[0], h: +z.split('x')[1], dsf: 2, mobile: true },
    );
    for (const view of views) {
      const tag = `${lang}_${view.w}x${view.h}`;
      b.dsf = view.dsf;
      await b.open(`bot&lang=${lang}&len=500&fakeads`, MAIN, view);
      if (!(await c.booted(tag))) continue;
      for (let race = 1; race <= RACES; race++) {
        await sleep(1200);
        await c.beats(45);
        if (await b.evaluate('__game.world.countdown > 0')) await moment(tag, `r${race}_start`);
        if (!(await c.until(RACING, { n: 10, tries: 200 }))) {
          console.log(`   ${tag}: race ${race} never got going (${await b.evaluate('__game.state')})`);
          break;
        }
        await c.beats(240);
        if (WORST_ROW) await b.evaluate(WORST);
        // the page's clock is the fake one, CSS animations run on the real one: four seconds into the race
        // is seven after the division plate went up, so its second line has folded away
        await b.evaluate(
          `document.querySelectorAll('#hud .league small').forEach((e) => e.getAnimations().forEach((a) => a.finish()))`,
        );
        await moment(tag, `r${race}_race`);
        const over = await b.evaluate(`(${banner})(${JSON.stringify(await longest(lang))})`);
        console.log(
          `   banner: "${over.text}" ${over.words.join('-')}, plate ${over.plate.join('-')}${over.over ? `  COVERS ${over.over} px OF THE PLATE` : ''}`,
        );
        if (PNG) await picture(`${tag}_banner`);
        await b.evaluate(`document.querySelector('#hud .banner').className = 'banner'`);
        if (RACES === 1) break;
        for (let i = 1; i < 30 && !(await b.evaluate(RESULTS)); i++) {
          await c.beats(EVERY);
          if (!(await b.evaluate(`__game.state === 'race'`))) break;
          if (PNG) await moment(tag, `r${race}_t${i}`);
        }
        if (!(await c.until(RESULTS, { n: 60, tries: 300, real: 2 }))) {
          console.log(`   ${tag}: no results screen after race ${race}`);
          break;
        }
        await c.armResults();
        if (!(await c.click('#results .again'))) {
          console.log(`   ${tag}: no next-race button after race ${race}`);
          break;
        }
        // an under-geared save with cash stops in the garage first; its foot button goes racing
        const STOP = '#garage .gfirst, #garage .primary.gback';
        if (await c.until(`!!document.querySelector('${STOP}')?.offsetParent`, { tries: 40 })) await c.click(STOP);
        await c.until(`__game.state === 'race'`, { tries: 300 });
      }
    }
  }
} finally {
  await b.quit();
}
for (const e of new Set(b.errors)) console.log(`PAGE ERROR ${e}`);
writeFileSync(join(OUT, 'hud.json'), JSON.stringify(rows));
console.log(`wrote ${join(OUT, 'hud.json')}`);
