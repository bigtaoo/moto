// §3.3.261: the built game open in two tabs of one real browser, on one storage. About a minute.
//
//   npm run check:tabs                                   the build in dist
//   node scripts/twoTabs.mjs <dist> [--only race,back]   a part of it
//   node scripts/twoTabs.mjs <dist> --webkit             in WebKit (§3.3.265, scripts/webkit/find.mjs)
//
//   race     both tabs ride: neither race is lost, and one tab at a time writes
//   back     a tab left on its title, or frozen, while the other rides
//   buy      a pack bought in one tab; the save cleared in one tab
//   gone     the other tab opened by mistake and closed, or crashed
//   three    three tabs, and the one that plays frozen for good
//   without  a browser that lacks what it takes, or has it and throws
//   behind   a tab opened in the background
//   late     the code that does all this arrives after the game has started without it
//   online   a second tab beside a multiplayer room
// Each part has a browser of its own, and four run at a time. No network, no money, no portal.

import { readFileSync } from 'node:fs';
import { SHOWN } from './smoke/checks.mjs';
import { sleep } from './smoke/browser.mjs';
import { freePort, relay } from './smoke/online.mjs';
import { race as ride, visit } from './upgrade/cross.mjs';
import { PG } from './upgrade/page.mjs';
import { NEW } from './upgrade/tab.mjs';

const { both } = await import(process.argv.includes('--webkit') ? './webkit/tab.mjs' : './upgrade/tab.mjs');

const MIDDLE = JSON.parse(readFileSync('src/saveVersions.r65.json', 'utf8')).middle;
const how = { shift: JSON.parse(MIDDLE[`${PG}save`]).at + 60000 - Date.now() };
const BOT = 'bot&len=500';
const NOTE = `document.querySelector('body > .overlay.blocker')`;
const AWAY = `!!${NOTE} && ${NOTE}.textContent.includes('another tab') && document.querySelector('#app').inert`;
const HERE = `!${NOTE} && !document.querySelector('#app').inert`;
const IN_RACE = `!!(window.__game && __game.world && __game.state === 'race')`;

/** A race over is stored once its counts are in, or a second later without them (OWED_MS in src/raceEnd.ts): its
 *  results are on the page before that, and on a busy machine a save read at once is a race short. */
const STORED_MS = 1300;
/** A tab with the lock and nobody writing is back after `LIE_MS` (src/pen.ts, 3 s) and perhaps a load of the page. */
const BACK_MS = 20000;
const settle = async (t) => {
  for (let i = 0; i < 6; i++) await t.beats(20), await sleep(30);
  await sleep(STORED_MS);
};
/** The bot rides one race from the boot, and what is stored of it. */
const race = async (t, build, o) => {
  const got = await ride(t, build, o);
  await sleep(STORED_MS);
  return { ...got, save: await t.save() };
};
/** `f` in the page until it holds, on the real clock; false after `ms`. */
const wait = async (t, f, ms) => {
  for (const to = Date.now() + ms; Date.now() < to; await sleep(50))
    if (await t.evaluate(f).catch(() => false)) return true;
  return false;
};
/** Until the lock of a tab that is gone is `t`'s, which stood in line for it, and how long that took. It is Chrome that
 *  lets go of it, when it gets round to it: seconds, and once past 35 on a busy machine (§3.3.264). What the game does
 *  about it is timed from here on. The two minutes are for a Chrome that never lets go. */
const inherits = async (t) => {
  const from = Date.now();
  const mine = `navigator.locks.query().then((q) => q.held.length === 1 && !q.pending.length)`;
  const ok = await wait(t, mine, 120000);
  return { ok, took: `the lock after ${((Date.now() - from) / 1000).toFixed(1)} s` };
};
/** The two tabs, on the save the parts begin with once the new game has had its first look at it. */
async function begin(r) {
  const [a, b] = [await r.tab(), await r.tab()];
  await a.restore(MIDDLE);
  const { save } = await visit(a, NEW, how);
  await a.blank();
  return { a, b, c: a.c, was: save };
}
/** Where a tab is, for a check that found it elsewhere. */
const seen = (t) =>
  t
    .evaluate(
      `[document.readyState, 'race at ' + Math.round(window.__game?.world?.time ?? -1), ...[...document.querySelectorAll('.overlay')].filter((e) => e.checkVisibility()).map((e) => (e.id || e.className) + ': ' + e.innerText.slice(0, 60).replace(/\\s+/g, ' '))].join(', ')`,
    )
    .catch((e) => e.message);
const told = (s) => s && `${s.races} races, ${s.cash} cash`;
/** "Play here", and the title or the race that is behind it. */
const here = async (t) => {
  await t.evaluate(`${NOTE}.querySelector('button').click()`);
  await wait(t, `document.readyState === 'complete' && ${HERE}`, 15000);
};
/** Something on the card that writes the save. */
const tap = async (t) => {
  await t.c.until(`!!document.querySelector('.mutebtn')`);
  await t.c.click('.mutebtn');
  await settle(t);
};
/** Put `js` in every document of the tab's before the game. */
const before = (t, js) => t.cdp('Page.addScriptToEvaluateOnNewDocument', { source: js });
const inRace = async (t) => {
  await t.open(NEW, BOT, how);
  return t.c.until(IN_RACE, { tries: 400 });
};

const PARTS = {
  async race(r) {
    const { a, b, c, was } = await begin(r);
    await inRace(b);
    await inRace(a);
    c.mark('race: the tab opened first stands behind the notice', await wait(b, AWAY, 10000));
    c.mark(
      'race: with the button under the key',
      await b.evaluate(`document.activeElement === ${NOTE}.querySelector('button')`),
    );
    const at = `JSON.stringify([__game.world.time ?? 0, __game.world.player?.z ?? 0, __game.world.countdown])`;
    const stood = await b.evaluate(at);
    await b.beats(600);
    c.mark('race: and nothing moves there', stood === (await b.evaluate(at)), stood);
    await a.results();
    // over to the other the moment the race is over: what is not in the storage yet has to be put there first
    await here(b);
    const one = await a.save();
    c.mark('race: a race just over is stored before the other tab reads', one.races === was.races + 1, told(one));
    c.mark('race: the tab that rode stands now', await wait(a, AWAY, 10000));
    await b.results();
    await settle(b);
    const two = await b.save();
    c.mark('race: both races count', two.races === was.races + 2 && two.cash > one.cash, told(two));
    await a.beats(300);
    c.mark('race: the standing tab writes nothing', JSON.stringify(two) === JSON.stringify(await a.save()));
  },

  async back(r) {
    const { a, b, c, was } = await begin(r);
    await visit(b, NEW, how);
    const one = (await race(a, NEW, how)).save;
    c.mark('back: a tab left on its title gives way', (await wait(b, AWAY, 10000)) && one.races === was.races + 1);
    await b.c.click('.mutebtn');
    await settle(b);
    c.mark('back: a tap that got through there changes nothing', (await b.save()).cash === one.cash);
    await here(b);
    await b.title();
    await tap(b);
    const now = await b.save();
    c.mark('back: on here, and the race is there', now.races === one.races && now.cash === one.cash, told(now));
    c.mark('back: the tab writes again', now.muted !== one.muted);

    // frozen on the title while it has the pen
    await b.cdp('Page.setWebLifecycleState', { state: 'frozen' });
    const t0 = Date.now();
    await inRace(a);
    c.mark('back: a frozen tab is not waited for long', Date.now() - t0 < 12000, `${Date.now() - t0} ms`);
    await a.results();
    await settle(a);
    const two = await a.save();
    await b.cdp('Page.setWebLifecycleState', { state: 'active' });
    c.mark('back: awake, it stands', await wait(b, AWAY, 10000));
    await b.c.click('.mutebtn');
    await settle(b);
    const three = await b.save();
    c.mark('back: and writes over nothing', three.races === was.races + 2 && three.cash === two.cash, told(three));
  },

  async buy(r) {
    const { a, b, c } = await begin(r);
    await visit(b, NEW, how);
    await visit(a, NEW, how);
    const was = await a.save();
    await a.c.press('buy: the store', '#titleinfo .storego');
    const pack = '.store .buy[data-p="cash_pack_small"]';
    await a.c.until(`!!document.querySelector('${pack}')`);
    await a.c.click(pack);
    for (let i = 0; i < 100 && (await a.save()).cash === was.cash; i++) await a.beats(6), await sleep(60);
    await settle(a);
    const paid = await a.save();
    c.mark('buy: the pack is paid out', paid.cash > was.cash, `${was.cash} -> ${paid.cash}`);
    await b.c.click('.mutebtn');
    await settle(b);
    await here(b);
    await b.title();
    await tap(b);
    const now = await b.save();
    const same = now.cash === paid.cash && JSON.stringify(now.mon.paid) === JSON.stringify(paid.mon.paid);
    c.mark('buy: the other tab has it, once', same, told(now));

    // the save cleared on this device: the tab that stood does not bring the old one back
    await b.c.press('buy: the settings', '#titleinfo .optsgo');
    await b.c.until(`!!document.querySelector('#paused [data-a="more"]')`);
    await b.c.click('#paused [data-a="more"]');
    for (const x of ['#paused [data-m="about"]', '.aboutpage [data-go="data"]', '.aboutpage [data-go="clear"]']) {
      await b.c.until(`!!document.querySelector('${x}')`);
      await b.c.click(x);
    }
    await b.evaluate('window.__old = true');
    await b.beats(60); // a second tap sooner is one that slipped
    await b.c.click('.aboutpage [data-go="clear"]');
    c.mark('buy: cleared, the page starts over', await wait(b, `!window.__old && ${HERE}`, 15000));
    await b.blank();
    await wait(a, `document.readyState === 'complete' && ${HERE}`, 15000);
    await settle(a);
    const left = await a.save();
    c.mark('buy: a save that was cleared stays cleared', !left || left.races === 0, told(left) ?? 'none');
  },

  async gone(r) {
    const { a, b, c, was } = await begin(r);
    // opened by mistake
    await inRace(a);
    await a.beats(400);
    await a.evaluate('void (window.__same = __game.world)');
    await visit(b, NEW, how);
    c.mark('gone: the race stands', await wait(a, AWAY, 10000));
    await b.close();
    const shut = await inherits(a);
    const on = Date.now();
    c.mark(
      'gone: the other tab closed, this one goes on by itself',
      shut.ok && (await wait(a, HERE, BACK_MS)),
      `${shut.took}, then ${((Date.now() - on) / 1000).toFixed(1)} s`,
    );
    c.mark(
      'gone: in the same race, at its pause menu',
      await a.evaluate(`__same === __game.world && ${SHOWN('#paused')}`),
    );
    await a.c.click('#paused [data-a="resume"]');
    await a.results();
    await settle(a);
    const one = await a.save();
    c.mark('gone: which counts', one.races === was.races + 1, told(one));

    // the tab that has the pen crashes
    const b2 = await r.tab();
    await visit(b2, NEW, how);
    await wait(a, AWAY, 10000);
    void b2.cdp('Page.crash').catch(() => {});
    const crash = await inherits(a);
    const from = Date.now();
    const back = crash.ok && (await wait(a, `document.readyState === 'complete' && ${HERE}`, BACK_MS));
    const locks = await a.evaluate('navigator.locks.query().then((q) => [q.held.length, q.pending.length].join())');
    const took = `${crash.took}, then ${((Date.now() - from) / 1000).toFixed(1)} s, locks held and waited for ${locks}`;
    c.mark('gone: the other tab crashed, this one comes back', back, took);
    await a.blank();
    const rode = (await race(a, NEW, how)).save;
    c.mark('gone: and is stored again', rode.races === one.races + 1, told(rode));
  },

  async three(r) {
    const { a, b: d, c, was: rode } = await begin(r);
    await visit(a, NEW, how);
    const e = await r.tab();
    await visit(d, NEW, how);
    await visit(e, NEW, how);
    const stand = async () => (await Promise.all([a, d, e].map((t) => t.evaluate(AWAY)))).map(Number).join('');
    await wait(d, AWAY, 10000);
    c.mark('three: one of them plays', (await stand()) === '110', await stand());
    await e.cdp('Page.setWebLifecycleState', { state: 'frozen' });
    await here(a);
    await a.c.until(HERE);
    c.mark('three: a frozen one locks nobody out', (await a.evaluate(HERE)) && (await d.evaluate(AWAY)));
    const last = (await race(a, NEW, how)).save;
    c.mark('three: and the race after it is stored', last.races === rode.races + 1, told(last));
    await e.cdp('Page.setWebLifecycleState', { state: 'active' });
    c.mark('three: awake, it stands', await wait(e, AWAY, 10000));
  },

  async late(r) {
    const { a, b, c, was } = await begin(r);
    await inRace(a);
    await b.holdBack('onePage');
    await visit(b, NEW, how);
    c.mark('late: the game does not wait for it', !(await a.evaluate(AWAY)), await seen(b));
    await a.results();
    await settle(a);
    const one = await a.save();
    await b.evaluate('window.__old = true');
    await b.free();
    c.mark('late: once it is there, the tab opened first stands', await wait(a, AWAY, 15000));
    c.mark('late: and the other one reads the save again', await wait(b, `!window.__old && ${HERE}`, 15000));
    await b.title();
    await tap(b);
    const two = await b.save();
    c.mark('late: with the race in it', one.races === was.races + 1 && two.races === one.races, told(two));
    // alone, with nothing to read again: it goes on where it is, and writes
    await a.close();
    await b.blank();
    await b.holdBack('onePage');
    await inRace(b);
    await b.evaluate('window.__old = true');
    await b.free();
    await sleep(3000);
    await b.results();
    await settle(b);
    const three = await b.save();
    const same = await b.evaluate(
      '(async () => !!window.__old && (await navigator.locks.query()).held.length === 1)()',
    );
    c.mark('late: alone, it takes the pen, plays on and is stored', same && three.races === two.races + 1, told(three));
  },

  async without(r) {
    const { a, c, was } = await begin(r);
    let { races } = was;
    const no = (o, k) => `Object.defineProperty(${o}, '${k}', { value: undefined, configurable: true });`;
    const lacks = {
      'no locks': no('navigator', 'locks'),
      'no channel': no('window', 'BroadcastChannel'),
      'locks that refuse': `navigator.locks.request = () => Promise.reject(new DOMException('no', 'SecurityError'));`,
      'a channel that throws': `window.BroadcastChannel = class { constructor() { throw new DOMException('no', 'SecurityError'); } };`,
    };
    for (const [what, js] of Object.entries(lacks)) {
      const { identifier } = await before(a, js);
      const from = a.errors.length;
      const got = await race(a, NEW, how);
      races++;
      const said = `${got.there ? 'at the results' : `not at the results: ${await seen(a)}`}, ${told(got.save)}`;
      c.mark(`without: ${what}, the game plays and is stored`, got.there && got.save.races === races, said);
      c.mark(`without: ${what}, no error`, a.errors.length === from, a.errors.slice(from).join(' | ').slice(0, 200));
      await a.cdp('Page.removeScriptToEvaluateOnNewDocument', { identifier });
    }
  },

  // it takes nothing from the one being played, and is there when it is looked at
  async behind(r) {
    const { a, b, c } = await begin(r);
    await inRace(a);
    await before(
      b,
      `window.__hide = !sessionStorage.seen; Object.defineProperty(document, 'hidden', { get: () => window.__hide }); Object.defineProperty(document, 'visibilityState', { get: () => window.__hide ? 'hidden' : 'visible' });`,
    );
    await b.open(NEW, 'len=500', how);
    c.mark('behind: a tab opened in the background stands', await b.c.until(AWAY));
    c.mark('behind: and the one in view plays on', await a.evaluate(HERE));
    await b.evaluate(
      `(sessionStorage.seen = 1, window.__hide = false, document.dispatchEvent(new Event('visibilitychange')))`,
    );
    await b.title();
    await here(b);
    c.mark('behind: it takes over at a tap', (await b.evaluate(HERE)) && (await wait(a, AWAY, 10000)));
  },

  async online(r) {
    const { a, b, c } = await begin(r);
    const port = await freePort();
    const srv = await relay(port);
    try {
      const page = `document.querySelector('.overlay.mppage')`;
      await visit(a, NEW, how, `len=500&relay=ws://127.0.0.1:${port}`);
      await a.c.click('#titleinfo .morego');
      await a.c.until(`!!document.querySelector('.overlay.morepage .mpgo')`, { tries: 300 });
      await a.c.click('.overlay.morepage .mpgo');
      await a.c.until(`!!${page}?.querySelector('.mprooms .mpnone')`, { tries: 300 });
      await a.c.click('.mpnew', page);
      c.mark('online: a room', srv.up && (await a.c.until(`!!${page}?.querySelector('.mplobby')`, { tries: 300 })));
      const one = (await race(b, NEW, how)).save;
      await a.beats(60);
      c.mark('online: no notice in the room', await a.evaluate(`!${NOTE} && !!${page}.querySelector('.mplobby')`));
      await a.evaluate(`${page}.querySelector('.mpleave').click()`);
      await settle(a);
      await a.evaluate(`document.querySelector('.overlay.mppage .back')?.click()`);
      c.mark('online: once out of it, there it is', await wait(a, AWAY, 10000));
      const now = await a.save();
      c.mark('online: and the other tab lost nothing', now.races === one.races && now.cash === one.cash, told(now));
    } finally {
      await srv.stop();
    }
  },
};

const at = process.argv.indexOf('--only');
const only = at > 0 ? process.argv[at + 1].split(',') : Object.keys(PARTS);
const dist = process.argv[2]?.startsWith('--') ? 'dist' : (process.argv[2] ?? 'dist');

/** A part takes under a minute; one that hangs is a failure, not a check that never ends. Seven minutes, as `gone` alone
 *  may wait twice two for Chrome's locks, and took over three on a busy machine with nothing wrong (§3.3.264). */
const LIMIT = 420000;
async function part(name) {
  const from = Date.now();
  const r = await both(null, dist);
  const open = [];
  const tab = r.tab;
  r.tab = async () => {
    const t = await tab();
    open.push(t);
    return t;
  };
  let late = 0;
  const limit = new Promise((_, bad) => {
    late = setTimeout(() => bad(new Error(`not done after ${LIMIT / 1000} s`)), LIMIT);
  });
  try {
    await Promise.race([PARTS[name](r), limit]);
  } catch (e) {
    return [`${name}: ${e.stack}`];
  } finally {
    clearTimeout(late);
    await r.quit();
    console.log(`-- ${name}: ${Math.round((Date.now() - from) / 1000)} s`);
  }
  const errors = open.flatMap((t) => t.errors).filter((e) => !/crash/i.test(e));
  return [...open.flatMap((t) => t.c.failed), ...errors.map((e) => `${name}: ${e.slice(0, 300)}`)];
}

const failed = [];
const line = async () => {
  for (let name = only.shift(); name; name = only.shift()) failed.push(...(await part(name)));
};
await Promise.all([line(), line(), line(), line()]);
console.log(failed.length ? `\nFAILED\n${failed.join('\n')}` : '\nevery two-tab check passed');
process.exit(failed.length ? 1 : 0);
