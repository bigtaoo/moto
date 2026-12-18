// The race HUD's own ruler (U04, §3.3.152). measure.mjs reads the HUD as one screen among 30; this reads
// the things the HUD card is judged on, at the countdown and a few seconds into the race:
//  - `centre`: what shows inside the middle 40% x 40% of the page (the road ahead), by name;
//  - `plates`: border width and corner radius of the top bar's plates and round signs;
//  - `font`: the smallest text that shows, and `buttons`: the short side of every button;
//  - with --dump, every HUD element's box and computed style, for a before/after diff (`--diff a b`).
// With --png it also saves a picture of each moment, and --races 2 rides on into the next race, taking a
// picture every --every beats (the headless playtest: the page's clock is the smoke test's fake one).
//
//   node scripts/ui_audit/hud.mjs dist <outdir> [--lang de,zh] [--view 384x636] [--dump] [--png] [--races 2]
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
  const plates = {};
  for (const sel of ['.place', '.place b', '.place span', '.hp i', '.cash', '.mutebtn', '.top .pausebtn']) {
    const el = (sel === '.mutebtn' ? document : hud).querySelector(sel);
    if (!el || !shows(el)) continue;
    const cs = getComputedStyle(el);
    plates[sel] = { border: cs.borderTopWidth, radius: cs.borderTopLeftRadius, ...box(el.getBoundingClientRect()) };
  }
  const out = { W, H, centre: [...centre].sort(), font, buttons, plates };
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
// mid-cup, the smoke test's save in today's format (as scripts/ui_audit/flow.mjs's MAIN)
const MAIN = JSON.stringify({ ...JSON.parse(CURRENT), cup: { race: 1, pts: [8, 10, 6, 5, 4, 3, 2, 1] } });
mkdirSync(OUT, { recursive: true });

const b = new ShotBrowser(DIST, 1280, 720);
const c = new Checks(b, '');
const rows = {};
const FREEZE = `document.getAnimations().forEach((a) => { a.pause(); a.currentTime = 300; })`;

async function moment(tag, at) {
  await b.evaluate('document.fonts.ready.then(() => true)').catch(() => false);
  await sleep(300);
  if (PNG) {
    const { data } = await b.cdp('Page.captureScreenshot', { format: 'png', fromSurface: true });
    writeFileSync(join(OUT, `${tag}_${at}.png`), Buffer.from(data, 'base64'));
  }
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
}

try {
  await b.start();
  for (const lang of LANGS) {
    for (const view of VIEWS.filter((v) => SIZES.includes(`${v.w}x${v.h}`))) {
      const tag = `${lang}_${view.w}x${view.h}`;
      b.dsf = view.dsf;
      await b.open(`bot&lang=${lang}&len=500&fakeads`, MAIN, view);
      if (!(await c.booted(tag))) continue;
      for (let race = 1; race <= RACES; race++) {
        await sleep(1200);
        await c.beats(45);
        if (await b.evaluate('__game.world.countdown > 0')) await moment(tag, `r${race}_start`);
        if (!(await c.until(RACING, { n: 10, tries: 200 }))) break;
        await c.beats(240);
        await moment(tag, `r${race}_race`);
        if (RACES === 1) break;
        for (let i = 1; i < 30 && !(await b.evaluate(RESULTS)); i++) {
          await c.beats(EVERY);
          if (!(await b.evaluate(`__game.state === 'race'`))) break;
          if (PNG) await moment(tag, `r${race}_t${i}`);
        }
        if (!(await c.until(RESULTS, { n: 60, tries: 300, real: 2 }))) break;
        await c.armResults();
        if (!(await c.click('#results .again'))) break;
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
