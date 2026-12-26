// P05: the day after. Three races in one session, and the third's card has the way to what waits tomorrow; then the
// same storage a day on: the return page comes by itself, once, its button pays what it shows, and neither a second
// tap nor coming in again pays twice.

import { ON_FIRST, PAGE, RESULTS, SHOWN } from './checks.mjs';
import { VETERAN } from './shim.mjs';
import { QUERY } from './veteran.mjs';

const DAY = 86_400_000;
const today = Math.floor(Date.now() / DAY);
/** Past the sponsors' and the league's doors, seen today. */
const SAVE = JSON.stringify({
  ...JSON.parse(VETERAN),
  races: 60,
  played: 60,
  live: { vis: today },
  lab: { sponsor: { at: Date.now() } },
});
const LOOK = `[...document.querySelectorAll('#results .tmrgo')].filter((e) => e.offsetParent)`;
const BACK = `document.querySelector('.overlay.subpage.bkpage')`;
const AT_TITLE = `${SHOWN('#title')} && !!document.querySelector('#title button:not([disabled])')`;
/** The page fetches its rows and words in real time. */
const SOON = { n: 1, tries: 400, real: 25 };
const DISK = `(() => { const s = JSON.parse(localStorage.getItem('dummy-brawl-v1'));
  return { cash: s.cash, gift: s.tmr.g, vis: s.live.vis, at: s.lab.sponsor?.at ?? 0 }; })()`;
/** The sum over the rows, and the rows' own sums over the button. */
const SUM = `(() => { const n = (e) => Number(e.textContent.replace(/[^0-9]/g, ''));
  return { sum: n(${BACK}.querySelector('.wbgift > b')),
    rows: [...${BACK}.querySelectorAll('.bkrows:not(.bkday) .dc:not(.bkweek) > b')].map(n) }; })()`;

/** Every page from here on has the device's clock `ms` ahead. */
async function ahead(b, ms) {
  const { identifier } = await b.cdp('Page.addScriptToEvaluateOnNewDocument', {
    source: `(() => { const D = Date; window.Date = class extends D {
      constructor(...a) { if (a.length) super(...a); else super(D.now() + ${ms}); }
      static now() { return D.now() + ${ms}; } }; })()`,
  });
  return () => b.cdp('Page.removeScriptToEvaluateOnNewDocument', { identifier });
}

async function races(b, c) {
  await b.open(QUERY, SAVE);
  if (!(await c.booted('back'))) return false;
  for (let n = 1; n <= 3; n++) {
    if (n > 1) await c.press(`back: race ${n}`, '#title button');
    if (!(await c.raceToResults(`back: race ${n}`))) return false;
    if (n < 3) {
      await c.fact(`back: race ${n}'s card has no word of tomorrow`, `!document.querySelector('#results .tmrgo')`);
      if (!(await c.resultsHome(`back: race ${n}`))) return false;
    }
  }
  await c.fact('back: the third card has it, once', `${LOOK}.length === 1`);
  await b.cdp('Emulation.setDeviceMetricsOverride', { width: 748, height: 241, deviceScaleFactor: 1, mobile: true });
  await c.fact(
    'back: and on a short landscape screen, on the first screen',
    `${LOOK}.length === 1 && ${ON_FIRST('.again', '.dayrow .tmrgo')}`,
  );
  await b.cdp('Emulation.setDeviceMetricsOverride', { width: b.w, height: b.h, deviceScaleFactor: 1, mobile: false });
  const was = await b.evaluate(DISK);
  await b.evaluate(`${LOOK}[0]?.click()`);
  if (!(await c.reach('back: the look ahead', `!!${BACK} && !!${BACK}.querySelector('.bkidle')`, SOON))) return false;
  await c.fact('back: nothing to take on it', `!${BACK}.querySelector('.wbtake')`);
  await c.press('back: the look ahead: Back', '.back', PAGE);
  await c.reach('back: the card is still there', `${RESULTS} && !${BACK}`);
  const now = await b.evaluate(DISK);
  c.mark('back: looking takes nothing', JSON.stringify(was) === JSON.stringify(now));
  return c.resultsHome('back: race 3');
}

export async function back(b, c) {
  if (!(await races(b, c))) return;
  const stop = await ahead(b, DAY);
  try {
    await b.open('lang=en&len=500');
    if (!(await c.reach('back: the next day, the page comes by itself', `!!${BACK}?.querySelector('.wbtake')`, SOON)))
      return;
    const was = await b.evaluate(DISK);
    const { sum, rows } = await b.evaluate(SUM);
    c.mark(
      'back: the gift and the purse add up to the sum',
      rows.length === 2 && rows[0] + rows[1] === sum && sum > 0,
      `${rows.join(' + ')} = ${sum}`,
    );
    c.mark('back: the gift is waiting on the disk', was.gift === today + 1);
    await b.evaluate(`(() => { const t = ${BACK}.querySelector('.wbtake'); t.click(); t.click(); })()`);
    await c.reach(
      'back: taken, and no second page',
      `${AT_TITLE} && !document.querySelector('.overlay.subpage')`,
      SOON,
    );
    const now = await b.evaluate(DISK);
    c.mark('back: paid what it showed, once', now.cash - was.cash === sum, `${was.cash} to ${now.cash}`);
    c.mark('back: the gift is gone and the day is noted', now.gift === 0 && now.vis === today + 1);
    c.mark('back: the purse starts over', now.at > was.at);

    await b.open('lang=en&len=500&again');
    await c.reach('back: in again', AT_TITLE, SOON);
    const came = await c.until(`!!${BACK}`, { n: 1, tries: 80, real: 25 });
    c.mark('back: no page the second time', !came);
    const last = await b.evaluate(DISK);
    c.mark('back: and nothing more paid', last.cash === now.cash, `${last.cash}`);
  } finally {
    await stop();
  }
}
