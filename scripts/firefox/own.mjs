// F01 (§3.3.253): the runs ./check.mjs makes in Firefox besides the smoke test's: what the engine itself has a say in.
// `live`, `framed`, `sound` and `thrown` leave the page its own clock; the others step it as the smoke test does.

import { execFileSync } from 'node:child_process';
import { readdirSync } from 'node:fs';
import { join } from 'node:path';
import { sleep } from '../smoke/browser.mjs';
import { MORE, RACING, RESULTS, SHOWN } from '../smoke/checks.mjs';
import { without } from '../smoke/labLoad.mjs';
import { VETERAN } from '../smoke/shim.mjs';
import { QUERY, toTitle } from '../smoke/veteran.mjs';

const KEY = 'dummy-brawl-v1';
/** Race, once the game behind it has come. */
const GO = '#title button:not([disabled])';
const TOP = `[...document.querySelectorAll('.overlay')].at(-1)`;
/** WebDriver's names for the keys. */
const LEFT = '\uE012';
const RIGHT = '\uE014';
/** Poll quickly, few frames at a time: the save's own timers run on the real clock. */
const SOON = { n: 1, tries: 200, real: 25 };

/** Firefox's settings, for the run that is about one. */
export const PREFS = {
  // "block all cookies": localStorage itself throws
  denied: { 'network.cookie.cookieBehavior': 2 },
};

/** `expr` in the page within `ms` of real time, looked at now and then. */
async function wait(b, expr, ms = 20_000) {
  for (const end = Date.now() + ms; Date.now() < end; await sleep(50))
    try {
      if (await b.evaluate(expr)) return true;
    } catch {
      /* between documents */
    }
  return false;
}
async function came(b, c, name, expr, ms) {
  const ok = await wait(b, expr, ms);
  c.mark(name, ok);
  if (ok && c.shots) await b.png(join(c.shots, `${name.replace(/[^a-z0-9]+/gi, '_')}.png`));
  return ok;
}
/** An empty document of the game's origin: storage can be put in order before the game loads. */
const aside = (b) => b.go('/blank');

const SAVE = `JSON.parse(localStorage.getItem('${KEY}') ?? '{}')`;
const ON = `${SHOWN('#hud')} && !(${SHOWN('#title')})`;
const AT_TITLE = `${SHOWN('#title')} && !!document.querySelector('${GO}')`;

/** Weave down the road and slap, as somebody who has just found the keys, until `stop` or the results; the seconds. */
async function ride(b, c, name, stop = 150_000) {
  await b.evaluate(`(() => { const f = (window.__f = { n: 0, slow: 0, last: performance.now(), t0: performance.now() });
    const on = (t) => { f.n++; if (t - f.last > 100) f.slow++; f.last = t; requestAnimationFrame(on); }; requestAnimationFrame(on); })()`);
  const t0 = Date.now();
  let over = false;
  for (let i = 0; !over && Date.now() - t0 < stop; i++) {
    const way = i % 2 ? LEFT : RIGHT;
    await b.key(way, true);
    await sleep(350);
    await b.key(way, false);
    await b.key(' ', true);
    await sleep(60);
    await b.key(' ', false);
    if (i === 20 && c.shots) await b.png(join(c.shots, `${name}_riding.png`));
    over = await b.evaluate(SHOWN('#results'));
  }
  const [n, slow, ms] = await b.evaluate('[__f.n, __f.slow, performance.now() - __f.t0]');
  console.log(`      ${((n / ms) * 1000).toFixed(0)} frames a second (drawn by the processor), ${slow} over 100 ms`);
  return over ? `${((Date.now() - t0) / 1000).toFixed(0)} s` : '';
}

/** A new player, with nothing of ours in the page: real clicks, real keys, Firefox's own frames. */
async function live(b, c) {
  await b.go('/?lang=en');
  // the first visit goes to its race by itself
  if (!(await came(b, c, 'live: the first race', ON))) return;
  await b.tap('canvas');
  const s = await ride(b, c, 'live');
  c.mark('live: ridden to its card', !!s, s);
  if (!s) return;
  await came(b, c, 'live: the card', `!!document.querySelector('#results .again')`);
  if (!(await came(b, c, 'live: it is on the disk', `${SAVE}.races === 1`))) return;
  const cash = await b.evaluate(`${SAVE}.cash`);
  await b.go('/?lang=en');
  await came(b, c, 'live: the title after a reload', AT_TITLE);
  await c.fact('live: with the same career', `${SAVE}.races === 1 && ${SAVE}.cash >= ${cash}`);
  c.mark('live: the collector was told', b.sent.length > 10, `${b.sent.length} events`);
}

/** As on a portal: the game in another site's frame, which has the keyboard until a click, and whose storage Firefox
 *  keeps apart from the same address opened by itself. */
async function framed(b, c) {
  await b.toHost();
  await b.evaluate(`localStorage.setItem('${KEY}', ${JSON.stringify(VETERAN)})`);
  await b.go('/?lang=en&len=700');
  if (!(await came(b, c, 'framed: the title', AT_TITLE))) return;
  await b.tap(GO);
  await came(b, c, 'framed: the race', ON);
  await c.fact('framed: the click took the keyboard', 'document.hasFocus()');
  const s = await ride(b, c, 'framed');
  c.mark('framed: ridden to its card', !!s, s);
  const races = JSON.parse(VETERAN).races + 1;
  await came(b, c, 'framed: it is on the disk', `${SAVE}.races === ${races}`);
  // the portal's page again, as on a visit tomorrow
  await b.toHost();
  await b.go('/?lang=en');
  await came(b, c, 'framed: the title again', AT_TITLE);
  await c.fact('framed: with the same career', `${SAVE}.races === ${races}`);
}

/** Every sound file, and the game's own sound after a person's click. */
async function sound(b, c) {
  const files = readdirSync(join(b.dir, 'audio')).filter((f) => f.endsWith('.mp3'));
  await aside(b);
  const read = await b.evaluate(`Promise.all(${JSON.stringify(files)}.map(async (f) => {
    try {
      const got = await new OfflineAudioContext(2, 44100, 44100).decodeAudioData(await (await fetch('/audio/' + f)).arrayBuffer());
      return [f, got.duration, Math.max(...got.getChannelData(0).map(Math.abs))];
    } catch (e) { return [f, 0, 0, String(e)]; }
  }))`);
  const mute = read.filter(([, s, peak]) => !(s > 0.02 && peak > 0.01));
  c.mark(
    `sound: ${files.length} files decode, none of them silent`,
    files.length > 40 && !mute.length,
    mute.join(' | '),
  );

  // the contexts the game makes, and what it starts in them
  await b.preload(`window.__ac = []; window.__started = 0;
    window.AudioContext = class extends AudioContext { constructor(...a) { super(...a); window.__ac.push(this); } };
    for (const C of [AudioBufferSourceNode, OscillatorNode]) { const start = C.prototype.start;
      C.prototype.start = function (...a) { window.__started++; return start.apply(this, a); }; }`);
  await b.evaluate(`localStorage.setItem('${KEY}', ${JSON.stringify(VETERAN)})`);
  await b.go('/?lang=en');
  if (!(await came(b, c, 'sound: the title', AT_TITLE))) return;
  await sleep(1000);
  await c.fact('sound: none before a click', `__ac.every((a) => a.state !== 'running')`);
  await b.tap(GO);
  await came(b, c, 'sound: running after one', `__ac.some((a) => a.state === 'running')`);
  await came(b, c, 'sound: in the race', `${ON} && __started > 3`);
  // what comes out of the game's last node, listened to for a moment
  const t = await b.evaluate('__ac.find((a) => a.state === "running")?.currentTime ?? -1');
  await sleep(500);
  await c.fact(
    'sound: and its clock goes on',
    `(__ac.find((a) => a.state === 'running')?.currentTime ?? -1) > ${t} + 0.2`,
  );
}

/** In the page: the words that lie under a scroll bar. Firefox lays a thin bar over the last 6 px of what scrolls,
 * where Chrome sets the words aside for its own (§3.3.263). A tenth of a pixel is let go: words set flush against the
 * bar came out 0.00003 px over it (§3.3.273). */
function underBar(top) {
  const under = [];
  for (const box of top.querySelectorAll('*')) {
    if (!/auto|scroll/.test(getComputedStyle(box).overflowY) || box.scrollHeight <= box.clientHeight + 1) continue;
    const edge = box.getBoundingClientRect().right - 6;
    const walk = document.createTreeWalker(box, NodeFilter.SHOW_TEXT);
    for (let n = walk.nextNode(); n; n = walk.nextNode()) {
      const range = document.createRange();
      range.selectNodeContents(n);
      const r = n.data.trim() && range.getBoundingClientRect();
      if (r?.width && r.right > edge + 0.1)
        under.push(`"${n.data.trim().slice(0, 24)}" ${(r.right - edge).toFixed(1)}`);
    }
  }
  return under;
}

/** The lobby and every department's page, for a player twenty hours in. */
async function depts(b, c) {
  const args = ['--import', 'tsx', 'scripts/ui_audit/lives.ts', '20'];
  const [save] = Object.values(JSON.parse(execFileSync(process.execPath, args, { maxBuffer: 1e8 })));
  if (!(await toTitle(b, c, 'depts', JSON.stringify(save), `${QUERY}&fakeads`))) return;
  await c.press('depts: More', '#titleinfo .morego');
  const lobby = `${TOP}.matches('.morepage')`;
  if (!(await c.reach('depts: the lobby', `${lobby} && !!${MORE}.querySelector('.dept')`))) return;
  const ids = await b.evaluate(`[...${MORE}.querySelectorAll('.dept')].map((e) => e.dataset.dept)`);
  const still = () => b.evaluate(`document.getAnimations().forEach((a) => { try { a.finish(); } catch {} })`);
  await still();
  if (c.shots) await b.png(join(c.shots, 'lobby.png'));
  c.mark('depts: all of them have a door', ids.length >= 10, ids.join(' '));
  for (const id of ids) {
    await c.press(`${id}: door`, `.dept[data-dept="${id}"]`, MORE);
    await c.until(`!${lobby}`);
    if (await b.evaluate(`${TOP}.matches('.signpage')`)) await c.press(`${id}: sign`, 'button.primary', TOP);
    const up = await c.until(`!${TOP}.matches('.signpage, .morepage') && !!${TOP}.querySelector('.card')`);
    const whole = up && (await c.whole());
    const words = up ? await b.evaluate(`${TOP}.querySelector('.card').innerText.trim().length`) : 0;
    c.mark(`${id}: its page, whole`, whole && words > 40, `${words} letters`);
    if (!up) return;
    await still();
    if (c.shots) await b.png(join(c.shots, `dept_${id}.png`));
    const under = await b.evaluate(`(${underBar})(${TOP})`);
    c.mark(`${id}: no words under the scroll bar`, !under.length, under.join(', '));
    await c.press(`${id}: back`, '.back', TOP);
    if (!(await c.until(lobby))) return c.mark(`${id}: back in the lobby`, false);
  }
}

const RULES = /^labRules-/;
const PAGE_JS = /^trainPage-/;
/** What a chunk we refused leaves in Firefox's console. */
const REFUSED = (e) =>
  /^log: Failed to load resource/.test(e) || /^uncaught: Loading module from .* was blocked/.test(e);

/** "Try again" on the wire: how many requests the server saw for the rules before the press and after it, and for a
 *  department's page, which is asked for again by its own door. The three ways a network fails. */
const WAYS = {
  dropped: ['drop', (b) => b.block(['*/labRules-*', '*/trainPage-*'])],
  refused: [503, (b) => b.block(['*/labRules-*', '*/trainPage-*'])],
  stalled: ['', (b) => (b.hold = /^(labRules|trainPage)-/)],
};
const retry = (way) => async (b, c) => {
  const asked = (re) => b.asked.filter((a) => re.test(a.name)).length;
  const more = async (name, re, had) => {
    for (let i = 0; i < 80 && asked(re) === had; i++) await sleep(25);
    c.mark(`${name}: asked for again`, asked(re) > had, `${had}, then ${asked(re)}`);
  };
  const [how, off] = WAYS[way];
  if (how) b.how = how;
  const on = async () => {
    await b.block([]);
    b.release();
  };
  await without(
    b,
    c,
    way,
    () => off(b),
    on,
    (had) => more(`rules ${way}: the button`, RULES, had),
  );
  // the page of a department, behind its door
  if ((await c.raceToResults(way)) && (await c.resultsHome(way))) {
    await off(b);
    await c.press(`${way}: More`, '#titleinfo .morego');
    const door = '.dept[data-dept="train"]';
    await c.reach(`${way}: the lobby`, `${TOP}.matches('.morepage') && !!${MORE}.querySelector('${door}')`);
    await c.press(`${way}: the gym's door`, door, MORE);
    await c.reach(
      `${way}: the page does not come, and that is said`,
      `/couldn|try again/i.test(document.querySelector('.loadnote.on')?.textContent ?? '')`,
      { n: 1, tries: 500, real: 25 },
    );
    // the network is back before the door is tried again, or, where nothing answers, once it has been
    const had = asked(PAGE_JS);
    if (how) await on();
    await c.press(`${way}: the door again`, door, MORE);
    if (how && (await c.startedOver(way, `!${TOP}.matches('.morepage')`))) {
      await c.press(`${way}: More again`, '#titleinfo .morego');
      await c.until(`!!${MORE}?.querySelector('${door}')`);
      await c.press(`${way}: the door once more`, door, MORE);
    }
    await more(`${way}: the page`, PAGE_JS, had);
    if (!how) await on();
    // an engine that keeps the sign's failure opens the page without it, as the game means it to (src/lab/core/open.ts)
    const sign = `${TOP}.matches('.signpage')`;
    const page = `!${TOP}.matches('.signpage, .morepage') && !!${TOP}.querySelector('.card')`;
    await c.reach(`${way}: its sign`, b.keeps ? `${sign} || (${page})` : sign, SOON);
    if (!b.keeps || (await b.evaluate(sign))) await c.press(`${way}: past the sign`, 'button.primary', TOP);
    await c.reach(`${way}: and it opens`, page);
  }
  b.forgive(0, REFUSED);
};

/** Storage with no room left in it, not a stand-in for it: the note, and the save when some is made. */
async function full(b, c) {
  await b.open(QUERY, VETERAN);
  if (!(await c.booted('full'))) return;
  const kb = await b.evaluate(`(() => { let n = 0; for (let size = 1 << 20; size; size >>= 1)
    for (;;) try { localStorage.setItem('filler' + n, 'x'.repeat(size)); n += 1; window.__kb = (window.__kb ?? 0) + size / 1024; } catch (e) { window.__why = e.name; break; }
    return [Math.round(window.__kb), window.__why]; })()`);
  c.mark('full: filled to the last letter', kb[0] > 1000, `${kb[0]} kB, then ${kb[1]}`);
  if (!(await c.raceToResults('full'))) return;
  const note = `!!document.querySelector('.savenote.on')`;
  // the save's own retries first: 13 s
  await c.reach('full: the card says it is not kept', `${note} && ${RESULTS}`, { n: 1, tries: 900, real: 25 });
  await c.press('full: try again, still full', '.savenote .again');
  await c.reach('full: no luck, and it shows', `!!document.querySelector('.savenote.no')`, SOON);
  await b.evaluate(
    `Object.keys(localStorage).filter((k) => k.startsWith('filler')).forEach((k) => localStorage.removeItem(k))`,
  );
  await c.press('full: try again', '.savenote .again');
  await c.reach('full: the note is gone', `!(${note})`, SOON);
  await c.fact(
    'full: the race is on the disk',
    `JSON.parse(localStorage.getItem('${KEY}')).races === __game.save.races`,
  );
}

/** No storage at all: the game goes on without, and says so. */
async function denied(b, c) {
  await b.open(QUERY, null);
  c.mark(
    'denied: the browser refuses it',
    await b.evaluate(
      `(() => { try { localStorage.length; return false; } catch (e) { return e.name === 'SecurityError'; } })()`,
    ),
  );
  if (!(await c.booted('denied')) || !(await c.raceToResults('denied'))) return;
  await c.reach('denied: the card says it is not kept', `!!document.querySelector('.savenote.on') && ${RESULTS}`, {
    n: 1,
    tries: 900,
    real: 25,
  });
  await c.press('denied: close the note', '.savenote .shut');
  // the first card has no way home yet
  await c.press('denied: a second race', '#results .again');
  const foot = '#garage .gfirst, #garage .primary.gback';
  await c.reach('denied: on, or the garage first', `${RACING} || !!document.querySelector('${foot}')`, {
    n: 10,
    tries: 400,
    real: 25,
  });
  if (!(await b.evaluate(RACING))) await c.press('denied: out of the garage', foot);
  if (!(await c.raceToResults('denied 2'))) return;
  if (await c.resultsHome('denied')) {
    await c.reach('denied: the sign on the title', `!!document.querySelector('.savemark')`, SOON);
  }
}

/** Things thrown in the game's own code, three ways, and what of them goes to the collector: where it was, in the
 *  game's files, and nothing of the page's address. */
async function thrown(b, c) {
  await aside(b);
  await b.evaluate(`localStorage.setItem('${KEY}', ${JSON.stringify(VETERAN)})`);
  await b.go(`/?${QUERY}&gid=secret42`);
  if (!(await came(b, c, 'thrown: racing', `!!window.__game && ${RACING}`))) return;
  const from = b.errors.length;
  // a frame that cannot draw
  await b.evaluate(`(() => { const st = __game.view.stage, was = st.camera;
    st.camera = null; setTimeout(() => { st.camera = was; }, 100); })()`);
  await sleep(300);
  // a promise nobody waits for, and a page's listener: a piece of the browser is missing when they reach for it
  await b.evaluate(`(() => { const make = Document.prototype.createElement; Document.prototype.createElement = null;
    setTimeout(() => { Document.prototype.createElement = make; }, 800); void __game.lab('train'); })()`);
  await sleep(1000);
  await b.evaluate(`(() => { const lower = String.prototype.toLowerCase; String.prototype.toLowerCase = null;
    try { window.dispatchEvent(new KeyboardEvent('keydown', { key: 'x' })); } finally { String.prototype.toLowerCase = lower; } })()`);
  await sleep(6500); // the collector's batch goes every five seconds
  const got = b.sent.filter((e) => e.e === 'error_report' || e.e === 'error_stack').map((e) => ({ e: e.e, ...e.d }));
  for (const g of got) console.log(`      ${g.e} ${g.kind} ${g.msg ?? ''} | ${g.at ?? g.stack}`);
  const file = /[\w-]+\.js:\d+:\d+/;
  for (const kind of ['js_error', 'unhandled_rejection']) {
    const said = got.filter((g) => g.kind === kind);
    c.mark(
      `thrown: ${kind} reported, with its place`,
      said.some((g) => g.e === 'error_report' && file.test(g.at ?? '')),
    );
    c.mark(
      `thrown: ${kind}'s stack read`,
      said.some((g) => g.e === 'error_stack' && file.test(g.stack)),
    );
  }
  const text = JSON.stringify(got);
  c.mark('thrown: nothing of the address in it', got.length > 0 && !/secret42|127\.0\.0\.1|https?:|gid=/.test(text));
  await c.fact('thrown: the game goes on', `__game.state === 'race' || __game.state === 'results'`);
  for (const e of b.errors.slice(from)) console.log(`      on purpose: ${e}`);
  b.errors.splice(from);
}

export const OWN = {
  live,
  framed,
  sound,
  depts,
  dropped: retry('dropped'),
  refused: retry('refused'),
  stalled: retry('stalled'),
  full,
  denied,
  thrown,
};
