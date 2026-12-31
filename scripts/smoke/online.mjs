// T17 (§3.3.142): multiplayer's screens, on a relay of our own. The other runs block dx.gamestao.com, so the
// More page there never shows the online door (that is the "no relay, no door" check, below on a refused
// port as well). This run starts the collector, whose /ws is the relay (server/main.ts), on a free port and
// a throwaway data folder, and plays one race between two headless Chromes: this run's desktop and a phone
// held upright beside it. The desktop opens a room, the phone joins it by its code, the countdown counts,
// the host starts it now, both ride it to the finish (the auto-throttle carries a 500 m road), and both
// see the results with the two humans side by side, each paid into its own save.
//
// Both pages run on the fake clock (shim.mjs), stepped here in step with real time: the relay's beat is real
// (100 ms a batch) and the client's playback and silence watch read performance.now().

import { spawn } from 'node:child_process';
import { mkdtempSync } from 'node:fs';
import { rm } from 'node:fs/promises';
import { createServer } from 'node:net';
import { tmpdir } from 'node:os';
import { join } from 'node:path';
import { Browser, sleep } from './browser.mjs';
import { BEAT, Checks, MORE } from './checks.mjs';
import { VETERAN } from './shim.mjs';
import { QUERY, toTitle } from './veteran.mjs';

/** A port nobody listens on, or a free one to listen on: the OS's pick, closed again. */
export const freePort = () =>
  new Promise((done) => {
    const s = createServer();
    s.listen(0, '127.0.0.1', () => {
      const { port } = s.address();
      s.close(() => done(port));
    });
  });

/** The collector with its relay, until `stop`. */
export async function relay(port) {
  const dir = mkdtempSync(join(tmpdir(), 'smoke-relay-'));
  const p = spawn(process.execPath, ['--import', 'tsx', 'server/main.ts'], {
    env: { ...process.env, PORT: String(port), COLLECT_DIR: dir, EXPORT_TOKEN: 'smoke' },
    stdio: ['ignore', 'pipe', 'pipe'],
  });
  let said = '';
  p.stdout.on('data', (d) => (said += d));
  p.stderr.on('data', (d) => (said += d));
  // until it is up or gone; a minute because on a busy machine reading its modules alone took over ten seconds (§3.3.264)
  for (let i = 0; i < 1200 && !said.includes('collector on') && p.exitCode === null; i++) await sleep(50);
  return {
    up: said.includes('collector on'),
    said: () => said,
    async stop() {
      p.kill();
      if (p.exitCode === null) await new Promise((r) => p.on('exit', r));
      await rm(dir, { recursive: true, force: true, maxRetries: 20, retryDelay: 100 }); // not `rmSync`: see Browser.quit
    },
  };
}

const DOOR = `!!(${MORE}) && !!${MORE}.querySelector('.mpgo')`;
const MP = `document.querySelector('.overlay.mppage')`;
const ROOMS = `!!(${MP}) && !!${MP}.querySelector('.mprooms .mpnone, .mprooms .mproom')`;
const LOBBY = `!!(${MP}) && !!${MP}.querySelector('.mplobby')`;
const SECS = `Number((${MP}.querySelector('.mpsecs') || {}).textContent)`;
const PEOPLE = `${MP}.querySelectorAll('.mppeople li:not(.ai)').length`;
const RESULTS = `!!document.querySelector('.overlay.mpres .mprow')`;
const CASH = `JSON.parse(localStorage.getItem('dummy-brawl-v1')).cash`;
const WHY = `(async () => JSON.stringify({
  rows: [...document.querySelectorAll('.overlay.mpres .mprow')].map((r) => r.innerText.replace(/\\s+/g, ' ')),
  cash: __game.save?.cash,
  notice: document.querySelector('.overlay.blocker')?.innerText ?? null,
  pen: ((q) => [q.held.length, q.pending.length])(await navigator.locks.query()),
}))()`;
const NO_SIDEWAYS = 'document.documentElement.scrollWidth <= innerWidth + 1';
// §3.3.144: each side wears its own paint (src/shop.ts' PAINTS 1 and 2), and must see the other's in the race
const HOST_SAVE = JSON.stringify({ ...JSON.parse(VETERAN), paint: { cur: 1, owned: [0, 1] } });
const PHONE_SAVE = JSON.stringify({ ...JSON.parse(VETERAN), paint: { cur: 2, owned: [0, 2] } });
/** Whether this page draws some rider in `body` (no AI rival wears either paint). */
const WEARS = (body) => `__game.view.riders.some((r) => r.body === ${body})`;

/** Both pages' clocks, `ms` of them, at the pace of real time; until `done` holds on both (or `ms` runs out). */
async function together(pages, ms, done = '') {
  for (let t = 0; t < ms; t += 50) {
    await sleep(50);
    for (const b of pages) await b.evaluate(`__clock.beats(3, ${BEAT})`).catch(() => undefined);
    if (done) {
      const ok = await Promise.all(pages.map((b) => b.evaluate(done).catch(() => false)));
      if (ok.every(Boolean)) return true;
    }
  }
  return !done;
}

/** No relay that answers: the More page has no online door (a port that refuses, so it says no at once). */
export async function offline(b, c) {
  const dead = await freePort();
  const from = b.errors.length;
  try {
    if (!(await toTitle(b, c, 'offline', VETERAN, `${QUERY}&relay=ws://127.0.0.1:${dead}`))) return;
    if (!(await c.press('offline: More', '#titleinfo .morego'))) return;
    await c.reach('offline: More open', `!!(${MORE})`);
    await sleep(1500); // the refused socket's answer, in real time
    await c.beats(10);
    await c.fact('offline: no online door', `!(${DOOR}) && !document.querySelector('.mpgo')`);
    await c.closePage('offline: More');
  } finally {
    // the browser's own line for the socket the port refused is this run's to expect
    b.forgive(from, (e) => /WebSocket connection to 'ws:\/\/127\.0\.0\.1:\d+\/ws.*ERR_CONNECTION_REFUSED/.test(e));
  }
}

/** One race between the desktop (host) and a phone. */
export async function online(b, c) {
  const port = await freePort();
  const r = await relay(port);
  c.mark('online: relay up', r.up, r.up ? '' : r.said().slice(-300));
  if (!r.up) return r.stop();
  const q = `${QUERY}&relay=ws://127.0.0.1:${port}`;
  const phone = new Browser(b.dir, 390, 844);
  const pc = new Checks(phone, c.shots);
  try {
    await phone.start();
    if (!(await toTitle(b, c, 'online host', HOST_SAVE, q))) return;
    if (!(await toTitle(phone, pc, 'online phone', PHONE_SAVE, q, { w: 390, h: 844, mobile: true }))) return;
    const cash0 = await b.evaluate(CASH);
    const phoneCash0 = await phone.evaluate(CASH);

    // the door, the page and its list (empty: nobody else is on this relay)
    await c.press('online: More', '#titleinfo .morego');
    if (!(await c.reach('online: the door shows', DOOR, { tries: 300, real: 20 }))) return;
    await c.click('.mpgo', MORE);
    if (!(await c.reach('online: room list', ROOMS, { tries: 300, real: 20 }))) return;
    await c.fact('online: no rooms yet', `!!${MP}.querySelector('.mpnone')`);

    // a room of our own: its code, the countdown, one human and seven for the AI
    await c.click('.mpnew', MP);
    if (!(await c.reach('online: lobby', LOBBY, { tries: 300, real: 20 }))) return;
    const code = await b.evaluate(`${MP}.querySelector('.mproomcode b').textContent.replace(/\\D/g, '')`);
    c.mark('online: a 6-digit room code', /^\d{6}$/.test(code), code);
    const s0 = await b.evaluate(SECS);
    c.mark('online: the countdown starts at 30 s or under', s0 > 25 && s0 <= 30, String(s0));
    await together([b], 2100);
    const s1 = await b.evaluate(SECS);
    c.mark('online: and counts down', s1 < s0 && s1 >= s0 - 3, `${s0} -> ${s1}`);
    await c.fact(
      'online: one human, seven seats for the AI',
      `${PEOPLE} === 1 && ${MP}.querySelectorAll('.mppeople li.ai').length === 7`,
    );
    await c.fact('online: the host can start now', `!!${MP}.querySelector('.mpgonow')`);

    // the phone: the room is on its list; it joins by the code
    await pc.press('online phone: More', '#titleinfo .morego');
    if (!(await pc.reach('online phone: the door shows', DOOR, { tries: 300, real: 20 }))) return;
    await pc.click('.mpgo', MORE);
    await pc.reach(
      'online phone: the room is listed',
      `!!${MP} && !!${MP}.querySelector('.mproom[data-code="${code}"]')`,
      {
        tries: 300,
        real: 20,
      },
    );
    await pc.fact('online phone: page fits across', NO_SIDEWAYS);
    await phone.evaluate(`(() => { const i = ${MP}.querySelector('.mpcode'); i.value = '${code}'; })()`);
    await pc.click('.mpjoingo', MP);
    if (!(await pc.reach('online phone: in the lobby', LOBBY, { tries: 300, real: 20 }))) return;
    await pc.fact('online phone: no start button for a guest', `!${MP}.querySelector('.mpgonow')`);
    if (!(await together([b, phone], 5000, `${PEOPLE} === 2`))) c.mark('online: both humans listed', false);
    else c.mark('online: both humans listed', true);
    await c.reach('online: lobby with two', LOBBY, { n: 1, tries: 2 });

    // start now: both race, with the other human's tag sky-blue and its dot the big one
    await c.click('.mpgonow', MP);
    const racing = `__game.state === 'race' && document.body.classList.contains('mpon') && !${MP}`;
    if (!(await together([b, phone], 8000, racing))) {
      c.mark('online: both racing', false);
      return;
    }
    c.mark('online: both racing', true);
    await together([b, phone], 4000);
    await c.reach('online: mid-race', 'true', { n: 1, tries: 1 });
    await c.fact(`online: the phone's rider in the phone's paint`, WEARS(0x7fd6b4));
    await pc.fact(`online phone: the host's rider in the host's paint`, WEARS(0xd83a2e));
    await c.fact(
      'online: one human dot on the bar (the other one)',
      `document.querySelectorAll('.prog .dot.human').length === 1`,
    );
    await c.fact(
      'online: no restart in the pause menu',
      `getComputedStyle(document.querySelector('#paused .opt[data-a="restart"]') || document.body).display === 'none' || !document.querySelector('#paused .opt[data-a="restart"]')`,
    );

    // to the finish and the results, on both
    if (!(await together([b, phone], 60000, RESULTS))) {
      c.mark(
        'online: results on both',
        false,
        `host ${await b.evaluate(RESULTS)}, phone ${await phone.evaluate(RESULTS)}`,
      );
      return;
    }
    c.mark('online: results on both', true);
    await c.reach('online: host results', RESULTS, { n: 1, tries: 2 });
    await pc.reach('online phone: results', RESULTS, { n: 1, tries: 2 });
    for (const [x, k, cash] of [
      [b, c, cash0],
      [phone, pc, phoneCash0],
    ]) {
      const who = x === b ? 'online host' : 'online phone';
      await k.fact(
        `${who}: two humans side by side`,
        `document.querySelectorAll('.overlay.mpres .mprow').length === 2`,
      );
      await k.fact(
        `${who}: one row is mine, with the cash`,
        `document.querySelectorAll('.overlay.mpres .mprow.me .mpcash').length === 1`,
      );
      await k.fact(
        `${who}: the other's prize is theirs`,
        `document.querySelectorAll('.overlay.mpres .mprow .mptheirs').length === 1`,
      );
      // the save is written once the race's counts are in, or `OWED_MS` (src/raceEnd.ts, 1 s) after the results without
      // them; ten seconds because on a busy machine that timer fires late (§3.3.264)
      for (const to = Date.now() + 10000; Date.now() < to && !((await x.evaluate(CASH)) > cash); ) await sleep(50);
      const now = await x.evaluate(CASH);
      // §3.3.276: and why not, when not: what the card says, what the page itself holds, whether it may write
      const why = now > cash ? '' : ` (${await x.evaluate(WHY)})`;
      k.mark(`${who}: paid into its own save`, now > cash, `${cash} -> ${now}${why}`);
      await k.fact(`${who}: back on the title under it`, `__game.state === 'title'`);
      // §3.3.255: the relay takes eight sockets from an address, so a race that kept its own would use them up
      await k.fact(`${who}: no connection left open`, '__sockets.every((s) => s.readyState > 1)');
    }
    await pc.fact('online phone: results fit across', NO_SIDEWAYS);
  } finally {
    for (const e of phone.errors) b.errors.push(`phone: ${e}`);
    for (const n of pc.failed) c.failed.push(`phone: ${n}`);
    c.passed.push(...pc.passed);
    await phone.quit();
    await r.stop();
  }
}
