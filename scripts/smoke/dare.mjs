// §3.3.177: a friend's challenge that comes in with the game. The copied line ends in a link to the game's
// page with the code as its payload; the Bridge hands the payload to the game, and a card with one button
// starts the dared race.
//
// The other runs block the Bridge, so nothing has a payload there. This run puts a stand-in for it in the
// page: the platform is `playgama` (the one whose page takes ?payload=, src/challenge.ts), the payload is
// the address's own, storage is the page's localStorage under the names the game uses there itself (so a
// save the shim seeds is the save the Bridge hands over) and the clipboard keeps what it was given.
//
// Nobody steers in the first two, and the races are `len=500` ones: the address may ask that of a build
// served from 127.0.0.1 (src/debugParams.ts `loopback`), as it may of the dev server. A rider nobody
// steers gets home on a free stage's road, and a run that gets home has a time and so a code. What it
// scores on the day's daily goes by the day (five falls and it is 0, and a 0 has no code), so nothing
// here waits for a daily's code.
//
//   sender     a veteran rides a free race and copies the challenge: the line ends in the link
//              (this and the next without the bot, whose runs are not kept and so have no challenge)
//   link       a returning player follows it: the card over the title, its button, the race on the friend's
//              road, the results that say how it went against the dare, and a dare back from them. Once more
//              with a code for a road of a licence class this player does not hold (§3.3.177, 12-25), and
//              once (after `old`, which finds out which stage the day's race is on) with a code for today's
//              daily, as far as the results and what they say of the dare
//   new        a new player with a free code for a stage they have not reached: the first race runs
//              first, the card comes over its results, which wait under it (no countdown, no Enter), and
//              its button starts that stage, which runs to results of its own (the crash lab not open yet)
//   old        yesterday's daily code: the card says that day is over and offers today's

import { sleep } from './browser.mjs';
import { PAGE, RACING, RESULTS, SHOWN, SUBPAGE } from './checks.mjs';
import { VETERAN } from './shim.mjs';
import { QUERY } from './veteran.mjs';

export const BRIDGE = `(() => {
  const no = () => {};
  // src/saveStore.ts: 'save' and 'save_bak' through the Bridge, 'dummy-brawl-v1' and '-bak' without it
  const at = (k) => (k === 'save' ? 'dummy-brawl-v1' : k.startsWith('save_') ? 'dummy-brawl-v1-' + k.slice(5) : k);
  window.__copied = '';
  window.bridge = {
    initialize: () => Promise.resolve(),
    EVENT_NAME: { PAUSE_STATE_CHANGED: 'p', AUDIO_STATE_CHANGED: 'a', INTERSTITIAL_STATE_CHANGED: 'i', REWARDED_STATE_CHANGED: 'r' },
    platform: {
      id: 'playgama', language: 'en', isAudioEnabled: true, on: no, sendMessage: no,
      get payload() { return new URLSearchParams(location.search).get('payload'); },
    },
    clipboard: { write: (s) => { window.__copied = s; return Promise.resolve(); } },
    advertisement: { isRewardedSupported: false, on: no, off: no, showInterstitial: no, showRewarded: no },
    storage: {
      get: (keys) => Promise.resolve(keys.map((k) => localStorage.getItem(at(k)))),
      set: (keys, vals) => { keys.forEach((k, i) => localStorage.setItem(at(k), vals[i])); return Promise.resolve(); },
      delete: (keys) => { keys.forEach((k) => localStorage.removeItem(at(k))); return Promise.resolve(); },
    },
  };
})();`;

const LINK = /https:\/\/playgama\.com\/game\/dummy-brawl\?payload=(F[0-9A-Z]+-[0-9A-Z]{2}-[0-9A-Z]+)$/;
/** A dare back: the line a dared race's own results copy, whichever kind of race it was. */
const BACK = String(/https:\/\/playgama\.com\/game\/dummy-brawl\?payload=[FD][0-9A-Z]+-[0-9A-Z]{2}-[0-9A-Z]+$/);
const CARD = `document.querySelector('.overlay.subpage .dareout')`;
const SAYS = `(${CARD} || {}).textContent || ''`;
const BUTTON = `((${PAGE} || document).querySelector('.pbody button') || {}).textContent || ''`;
/** The line the results give the run against the dare (dareBeat, dareShort). */
const TOLD = `/Challenge (not )?beaten/.test((document.querySelector('#results .gline') || {}).textContent || '')`;
const ENTER = `document.body.dispatchEvent(new KeyboardEvent('keydown', { key: 'Enter', bubbles: true }))`;
/** The card needs two looks 400 ms apart, in real time (src/app/dareOffer.ts). */
const SOON = { n: 2, tries: 200, real: 50 };

/** A free race on the first stage, 61.0 s on road 71; the same on a licence class's road (track 6, the car
 *  park, src/sim/roads.ts), which this veteran has no licence for; today's daily on its stage, to score more than 1 in; and
 *  a daily from a day long gone. */
const FREE = 'F1Z-00-1EU';
const ROAD = 'F1Z-60-1EU';
const TODAY = (div, tier) => `D${B36(Math.floor(Date.now() / 86_400_000))}-${B36(div)}${B36(tier)}-1`;
const B36 = (n) => n.toString(36).toUpperCase();
const OLD = 'D1-00-JG';

/** No bot (a bot's run is not kept, so its results have no challenge on them), so no `__game`: the DOM says. */
const HOME = `${SHOWN('#title')} && !document.querySelector('.launch') && !!document.querySelector('#titleinfo .dailygo, #titleinfo .morego')`;
const AWAY = `!(${SHOWN('#title')}) && !(${SHOWN('#results')}) && !document.querySelector('.overlay.subpage')`;
/** A race nobody steers still ends: the results, with the challenge button on them. */
const DONE = `${SHOWN('#results')} && !!document.querySelector('#results .dareme')`;
const LONG = { n: 120, tries: 600, real: 2 };

/** §3.3.274: on a platform's page the settings offer no full screen of the game's own (the platform has the button). */
async function noFull(c) {
  if (
    (await c.press('hosted: settings', '#titleinfo .optsgo')) &&
    (await c.reach('hosted: settings open', SHOWN('#paused'))) &&
    (await c.press('hosted: more', '#paused [data-a="more"]')) &&
    (await c.reach('hosted: page 2', `!!document.querySelector('#paused [data-m="keys"]')`))
  ) {
    await c.fact('hosted: no full screen of our own', `!document.querySelector('#paused [data-m="full"]')`);
    await c.press('hosted: page 2 back', '#paused [data-a="back"]');
    await c.reach('hosted: page 1 again', `!!document.querySelector('#paused [data-a="more"]')`);
  }
  await c.press('hosted: settings close', '#paused [data-a=resume]');
  return c.reach('hosted: settings closed', `${HOME} && !(${SHOWN('#paused')})`);
}

async function sender(b, c) {
  await b.open('lang=en&len=500', VETERAN);
  if (
    !(await c.reach('dare sender: the title', HOME, { tries: 400 })) ||
    !(await noFull(c)) ||
    !(await c.press('dare sender: free race', '#titleinfo .freego')) ||
    !(await c.reach('dare sender: the picker', SUBPAGE)) ||
    !(await c.press('dare sender: the first stage', '.pick', PAGE)) ||
    !(await c.reach('dare sender: the race is on', AWAY, { n: 30, tries: 100 }))
  )
    return false;
  // the road is the save's (src/raceOpts.ts) and the rider gets home on it; were a later sim to leave them
  // out there, the next go is another road
  let home = false;
  for (let go = 0; go < 3 && !home; go++) {
    if (!(await c.until(SHOWN('#results'), LONG))) break;
    home = await b.evaluate(`!!document.querySelector('#results .dareme')`);
    if (home) break;
    await c.armResults();
    if (!(await c.click('#results .again')) || !(await c.until(AWAY, { n: 30, tries: 100 }))) break;
  }
  c.mark('dare sender: results with the challenge on them', home);
  if (!home || !(await c.press('dare sender: challenge a friend', '#results .dareme'))) return false;
  await c.reach('dare sender: the line is on the card', `!!document.querySelector('#results .dareout').textContent`);
  const line = await b.evaluate(`document.querySelector('#results .dareout').textContent`);
  c.mark('dare sender: the line ends in the link', LINK.test(line), line);
  await c.fact(
    'dare sender: the clipboard got the same line',
    `window.__copied === document.querySelector('#results .dareout').textContent`,
  );
  await c.fact(
    'dare sender: the line breaks between words',
    `(() => { const s = getComputedStyle(document.querySelector('#results .dareout')); return s.wordBreak !== 'break-all' && s.overflowWrap === 'anywhere'; })()`,
  );
  return true;
}

/** A returning player follows the link: the boot shows the title card and the card comes over it. `says`
 *  is what the card must say, `where` what the results' own line must (the stage, or the day's points).
 *  `back`: the dared race has a code of its own to send back (a free race: see the head of this file). */
async function link(b, c, kind, code, says, where, back = true) {
  await b.open(`lang=en&len=500&payload=${code}`, VETERAN);
  if (!(await c.reach(`${kind}: the card over the title`, `${SHOWN('#title')} && !!${CARD}`, SOON))) return;
  await c.fact(`${kind}: it says what to beat`, `${says}.test(${SAYS})`);
  await c.fact(
    `${kind}: one button`,
    `${PAGE}.querySelectorAll('.pbody button').length === 1 && ${BUTTON} === 'Take it on'`,
  );
  await b.evaluate(ENTER);
  await c.beats(30);
  await c.fact(`${kind}: Enter does not start a race under it`, `${SHOWN('#title')} && !!${CARD}`);
  if (!(await c.press(`${kind}: take it on`, '.pbody button', PAGE))) return;
  if (!(await c.reach(`${kind}: the race is on`, AWAY, { n: 30, tries: 100 }))) return;
  if (!(await c.reach(`${kind}: results`, back ? DONE : SHOWN('#results'), LONG))) return;
  await c.fact(`${kind}: the dared race's results`, `${where}.test(document.querySelector('#results').textContent)`);
  await c.fact(`${kind}: they say how it went against the dare`, TOLD);
  if (!back) return;
  // the friend can send one back, link and all
  if (!(await c.press(`${kind}: dare back`, '#results .dareme'))) return;
  await c.reach(`${kind}: the line back is on the card`, `!!document.querySelector('#results .dareout').textContent`);
  await c.fact(
    `${kind}: the line back ends in the link`,
    `${BACK}.test(document.querySelector('#results .dareout').textContent)`,
  );
}

/** A new player with a free code: race 1 first, then the card over its results, which wait under it. */
async function fresh(b, c) {
  await b.open(`${QUERY}&payload=${FREE}`, null);
  if (!(await c.booted('dare new player')) || !(await c.raceToResults('dare new player 1'))) return;
  if (!(await c.reach('dare new player: the card over the first results', `${RESULTS} && !!${CARD}`, SOON))) return;
  await c.fact('dare new player: it says the time to beat', `${SAYS}.includes('61.0')`);
  // the results card goes on by itself after its beats and a countdown (§3.3.146): not under this card
  for (let i = 0; i < 240; i++) {
    await sleep(50);
    await c.beats(30);
  }
  await b.evaluate(ENTER);
  await c.beats(30);
  await c.fact('dare new player: the results wait under the card', `${RESULTS} && !!${CARD}`);
  if (!(await c.press('dare new player: take it on', '.pbody button', PAGE))) return;
  await c.reach(
    'dare new player: the free race on that stage',
    `${RACING} && __game.flow.kind === 'free' && __game.flow.free.div === 0 && __game.flow.free.tier === 0 && __game.flow.free.stake === 0`,
    { n: 30, tries: 100 },
  );
  await c.fact('dare new player: the card is gone', `!document.querySelector('.overlay.subpage')`);
  // a free race with one race behind the player: before the free races, the daily and the crash lab open
  await c.reach('dare new player: the dared race ends in results', RESULTS, { n: 120, tries: 200, real: 2 });
  await c.fact('dare new player: the card does not come back', `!document.querySelector('.overlay.subpage .dareout')`);
}

/** A daily code from another day: nothing to beat any more, so the card offers today's. Answers with the stage
 *  today's is on (the bot's page has the game's handle, and the race's options are in its replay). */
async function old(b, c) {
  await b.open(`${QUERY}&payload=${OLD}`, VETERAN);
  if (!(await c.booted('dare old')) || !(await c.raceToResults('dare old'))) return null;
  if (!(await c.reach('dare old: the card over the results', `${RESULTS} && !!${CARD}`, SOON))) return null;
  await c.fact(
    'dare old: it says that day is over',
    `${SAYS}.includes("That day's race is over.") && ${BUTTON} === "Today's race"`,
  );
  if (!(await c.press('dare old: today instead', '.pbody button', PAGE))) return null;
  if (!(await c.reach('dare old: the daily is on', `${RACING} && __game.flow.kind === 'daily'`, { n: 30, tries: 100 })))
    return null;
  return b.evaluate(
    `(() => { const o = JSON.parse(__game.replay()).opts; return [o.road ?? o.div ?? 0, o.tier ?? 0]; })()`,
  );
}

export async function dare(b, c) {
  const { identifier } = await b.cdp('Page.addScriptToEvaluateOnNewDocument', { source: BRIDGE });
  // a keyboard player's countdown waits for the keys to reach the game (src/keyWait.ts), which a headless
  // page that nobody clicked in never has; the bot's races do not ask
  await b.cdp('Emulation.setFocusEmulationEnabled', { enabled: true });
  try {
    await sender(b, c);
    await link(b, c, 'dare free link', FREE, '/61\\.0/', '/Rookie Meadow/');
    await link(b, c, 'dare road link', ROAD, '/61\\.0.*Trolley Park/', '/Trolley Park/');
    await fresh(b, c);
    const stage = await old(b, c);
    c.mark("dare old: today's stage", Array.isArray(stage), JSON.stringify(stage));
    if (Array.isArray(stage))
      await link(b, c, 'dare daily link', TODAY(...stage), '/score more than 1/', '/Daily points/', false);
  } finally {
    await b.cdp('Emulation.setFocusEmulationEnabled', { enabled: false });
    await b.cdp('Page.removeScriptToEvaluateOnNewDocument', { identifier });
  }
}
