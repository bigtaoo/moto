// X01: storage that stops taking the save. Two races are ridden and none of it reaches the disk: the page has to say
// so, once, in words that can be read, and keep a sign in the title's corner. Then storage works again and the
// note's own button puts everything on the disk: the same career in memory and after a reload.

import { RESULTS, TITLE } from './checks.mjs';
import { VETERAN } from './shim.mjs';
import { QUERY } from './veteran.mjs';

const KEY = 'dummy-brawl-v1';
/** The note is on the page, whole, and is what a tap in its middle meets. */
const NOTE = `(() => { const e = document.querySelector('.savenote.on'); if (!e) return false;
  const r = e.getBoundingClientRect(), p = e.querySelector('p').getBoundingClientRect();
  return r.left >= 0 && r.top >= 0 && r.right <= innerWidth && r.bottom <= innerHeight && p.height > 0
    && e.contains(document.elementFromPoint(p.left + p.width / 2, p.top + p.height / 2)); })()`;
const NO_NOTE = `!document.querySelector('.savenote.on')`;
const MARK = `!!document.querySelector('#titleinfo .corner .savemark')`;
const RACES = `JSON.parse(localStorage.getItem('${KEY}')).races`;
/** Poll quickly, few frames at a time: the note's own timer runs on the real clock. */
const SOON = { n: 1, tries: 200, real: 25 };

export async function saveFail(b, c) {
  await b.open(QUERY, VETERAN);
  if (!(await c.booted('save'))) return;
  await b.evaluate(`(() => { const set = Storage.prototype.setItem; window.__full = true;
    Storage.prototype.setItem = function (k, v) {
      if (window.__full && k.startsWith('${KEY}')) throw new DOMException('full', 'QuotaExceededError');
      return set.call(this, k, v); }; })()`);
  const before = await b.evaluate(RACES);

  if (!(await c.raceToResults('save: first race'))) return;
  await c.reach('save: the results say it is not kept', `${NOTE} && ${RESULTS}`, SOON);
  await c.fact('save: in words', `/unsaved progress is lost/.test(document.querySelector('.savenote p').textContent)`);
  await c.press('save: close the note', '.savenote .shut');
  if (!(await c.resultsHome('save: first race'))) return;
  await c.reach('save: the sign is on the title', MARK, SOON);

  await c.press('save: second race', '#title button');
  if (!(await c.raceToResults('save: second race'))) return;
  await c.beats(120);
  await c.fact('save: it is not said twice', NO_NOTE);
  if (!(await c.resultsHome('save: second race'))) return;
  await c.fact('save: neither race is on the disk', `${RACES} === ${before}`);
  await c.reach('save: the sign is still there', MARK, SOON);

  await c.press('save: tap the sign', '.savemark');
  await c.reach('save: the note again', `${NOTE} && ${TITLE}`, SOON);
  await c.press('save: try again, still full', '.savenote .again');
  await c.reach('save: no luck, and it shows', `${NOTE} && !!document.querySelector('.savenote.no')`, SOON);
  await b.evaluate('window.__full = false');
  await c.press('save: try again', '.savenote .again');
  await c.reach('save: the note and the sign are gone', `${NO_NOTE} && !(${MARK})`, SOON);
  await c.fact('save: both races are on the disk', `${RACES} === ${before + 2}`);
}
