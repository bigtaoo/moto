// §3.3.216: how many rounds of requests a screen takes to open, every script answered 300 ms late: a page whose code
// asks for its words, whose words ask for its numbers, is three rounds on a phone far from the server. A round is the
// scripts asked for before the first of them can have come back. No bot: the page is a returning player's, tapped the
// moment the card is up, which is before anything has been fetched ahead.
//
//   npm run build
//   node scripts/ui_audit/waves.mjs dist

import { resolve } from 'node:path';
import { Browser, sleep } from '../smoke/browser.mjs';
import { Checks, MORE, SHOWN } from '../smoke/checks.mjs';
import { VETERAN } from '../smoke/shim.mjs';

const LATE_MS = 300;
/** Class S, every department open, every sign still to come. */
const SAVE = JSON.stringify({
  ...JSON.parse(VETERAN),
  races: 200,
  played: 200,
  reborn: 4,
  cash: 9e6,
  lab: { licence: { earned: 4 } },
});
const READY = `${SHOWN('#title')} && !!document.querySelector('#titleinfo .morego')`;
/** What each may take. */
const MOST = 2;

const b = new Browser(resolve(process.argv[2] ?? 'dist'), 1280, 720);
const c = new Checks(b, '');

/** The rounds in what was asked for since the list was last emptied. */
function rounds() {
  const out = [];
  let from = -1e9;
  for (const { name, at } of b.asked) {
    if (at - from >= LATE_MS) {
      out.push([]);
      from = at;
    }
    out.at(-1).push(name.replace(/-[\w-]{8}\.js$/, ''));
  }
  return out;
}

async function open(name, sel, within, there) {
  b.asked = [];
  const t0 = Date.now();
  // `there`: the click and the look in one go, so that nothing fetched ahead gets in between
  if (!(await c.click(sel, within))) return c.mark(`${name}: a door`, false, `no ${sel}`);
  const up = await c.until(there, { n: 1, tries: 800, real: 10 });
  const ms = Date.now() - t0;
  await sleep(2 * LATE_MS); // what it fetches once it is up is a round too
  const r = rounds();
  c.mark(`${name}: ${MOST} rounds or fewer`, up && r.length <= MOST, `${r.length} rounds, ${ms} ms`);
  for (const [i, names] of r.entries()) console.log(`       ${i + 1}: ${names.join(' ')}`);
}

const SIGN = `document.querySelector('.overlay.signpage')`;
const PAGES = `document.querySelectorAll('.overlay.subpage:not(.morepage):not(.signpage)')`;

try {
  await b.start();
  await b.cdp('Network.setCacheDisabled', { cacheDisabled: true });
  for (const dept of ['', 'rally', 'tower', 'league']) {
    await b.open('lang=de', SAVE);
    if (!(await c.until(READY, { n: 2, tries: 900, real: 10 }))) {
      c.mark('the title', false);
      continue;
    }
    b.delay = LATE_MS;
    if (!dept) await open('lobby', '#titleinfo .morego', undefined, `!!(${MORE}) && !!${MORE}.querySelector('.dept')`);
    else {
      await c.click('#titleinfo .morego');
      await c.until(`!!(${MORE}) && !!${MORE}.querySelector('.dept')`, { tries: 800 });
      await sleep(4 * LATE_MS);
      await open(dept, `[data-dept=${dept}]`, MORE, `!!(${SIGN}) || ${PAGES}.length > 0`);
      if (await b.evaluate(`!!(${SIGN})`))
        await open(`${dept} past its sign`, 'button.primary', SIGN, `${PAGES}.length > 0`);
    }
    b.delay = 0;
  }
} finally {
  await b.quit();
}
for (const e of new Set(b.errors)) console.log(`PAGE ERROR ${e}`);
process.exitCode = c.failed.length || b.errors.length ? 1 : 0;
