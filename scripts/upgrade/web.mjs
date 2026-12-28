// §3.3.266: the crossings of a save that has the test lab already (the web page's players). The lab is compared field
// by field: both versions open every department on the same save, and what they leave is held side by side.

import { sleep } from '../smoke/browser.mjs';
import { MORE, SHOWN } from '../smoke/checks.mjs';
import { NEW_THINGS, race, same, visit } from './cross.mjs';
import { LAUNCH, beyond, diff, say, tidy } from './diff.mjs';
import { edit } from './saves.mjs';
import { NEW, OLD } from './tab.mjs';

const TOP = `[...document.querySelectorAll('.overlay')].at(-1)`;
const is = (sel) => `!!${TOP}?.matches(${JSON.stringify(sel)})`;

/** What the new version writes down in the lab when its pages are seen, and the old one has no word for. */
const SEEN = [/^lab\.lobby\.news(\..*)?$/, /^mon\.starterTold$/];

/** The lobby, from the card. */
async function lobby(tab) {
  if (!(await tab.title())) return false;
  return (await tab.c.click('#titleinfo .morego')) && (await tab.c.until(`!!${MORE}?.querySelector('.dept')`));
}

/** Into a department from the lobby, past the sign the first visit meets. */
export async function enter(tab, id) {
  const { c } = tab;
  if (!(await c.click(`.dept[data-dept="${id}"]`, MORE))) return false;
  if (!(await c.until(`!${is('.morepage')}`))) return false;
  if (!(await tab.evaluate(is('.signpage')))) return true;
  return (await c.click('button.primary', TOP)) && (await c.until(`!${is('.signpage, .morepage')}`));
}

/** From the boot into one department; false if it is not open. */
export async function into(tab, build, id, how) {
  await tab.open(build, 'len=500', how);
  return (await lobby(tab)) && enter(tab, id);
}

/** What stands after a visit: the save and the page's errors since `from`. */
async function left(tab, how, from, more) {
  for (let i = 0; i < 6; i++) await tab.beats(12), await sleep(30);
  return {
    ...more,
    save: await tab.save('', how.bridge !== false),
    errors: tab.errors.slice(from),
  };
}

/** Every open department looked into once, one after the other, and nothing pressed in any. */
export async function tour(tab, build, how) {
  const from = tab.errors.length;
  await tab.open(build, 'len=500', how);
  const shut = [];
  let there = await lobby(tab);
  const ids = there
    ? await tab.evaluate(`[...${MORE}.querySelectorAll('.dept:not(.wait)')].map((e) => e.dataset.dept)`)
    : [];
  for (const id of ids) {
    if (!there && !(await (tab.open(build, 'len=500', how), lobby(tab)))) break;
    if (!(await enter(tab, id))) shut.push(id);
    for (let i = 0; i < 3; i++) await tab.beats(12), await sleep(15);
    there = (await tab.c.click('.back', TOP)) && (await tab.c.until(is('.morepage'), { tries: 40 }));
  }
  return left(tab, how, from, { ids, shut });
}

/** What is owned by its number, not by its place in the list: a paint come in the middle moves none of the others. */
function owns(save) {
  const s = tidy(save);
  const byId = (list) => Object.fromEntries((list ?? []).map((i) => [`#${i}`, true]));
  for (const k of ['garage', 'paint', 'hat']) {
    s[k].owned = byId(s[k].owned);
    if (s.lab?.owned?.[k]) s.lab.owned[k] = byId(s.lab.owned[k]);
  }
  s.ach = byId(s.ach);
  s.open = byId(s.open);
  return s;
}

/** The differences in which `b` has less than `a`: a smaller number, a thing that is gone or was swapped for another. */
export const poorer = (a, b, ...ok) =>
  diff(owns(a), owns(b)).filter(
    (d) => d.was !== undefined && !(typeof d.was === 'number' && d.is > d.was) && !ok.some((re) => re.test(d.path)),
  );

/** The levels an archive page still has to hand over, taken; how often its button was there. */
async function claim(tab, how) {
  if (!(await into(tab, NEW, 'archive', how))) return { times: -1, save: null };
  await tab.c.until(`!!${TOP}?.querySelector('.lvroad')`);
  let times = 0;
  while (times < 40 && (await tab.c.click('.lvclaim', TOP))) times++, await tab.beats(30);
  return left(tab, how, tab.errors.length, { times });
}

/** Web -> new, the lab: each department as the old one shows it, what is owed once, and nothing given twice. */
export async function lab(tab, name, store, how) {
  const { c } = tab;
  const n = `${name}, the lab`;
  await tab.restore(store);
  const old = await tour(tab, OLD, how);
  await tab.restore(store);
  const now = await tour(tab, NEW, how);
  const missing = old.ids.filter((id) => !now.ids.includes(id));
  c.mark(
    `${n}: every department that was open still is`,
    old.ids.length > 1 && !missing.length,
    `${old.ids.length} open; ${missing}`,
  );
  c.mark(`${n}: and lets in`, !old.shut.length && !now.shut.length, `old ${old.shut}; new ${now.shut}`);
  c.mark(
    `${n}: no page error`,
    !old.errors.length && !now.errors.length,
    [...old.errors, ...now.errors].join(' | ').slice(0, 300),
  );
  same(c, `${n}: every field as the web version leaves it`, old.save, now.save, LAUNCH, ...how.from.may, ...SEEN);
  const again = await tour(tab, NEW, how);
  same(c, `${n}: a second look changes nothing`, now.save, again.save, LAUNCH);

  // a level costs less experience than it did: the ones that came with that are handed over, once
  const took = await claim(tab, how);
  const { archive } = took.save.lab;
  c.mark(`${n}: the archive's experience is untouched`, archive.xp === now.save.lab.archive.xp, `${archive.xp}`);
  const lost = poorer(again.save, took.save, LAUNCH, /^lab\.box\.(toward|dry)$/);
  c.mark(`${n}: its new levels only add`, !lost.length && archive.got >= again.save.lab.archive.got, say(lost));
  const twice = await claim(tab, how);
  c.mark(`${n}: and once`, twice.times === 0, `level ${again.save.lab.archive.got} to ${archive.got}`);
  // a medal the gifts have earned comes at the next launch (as in ./cross.mjs), and the lab's own note of the looks
  // (src/lab/core/owned.ts) is written on the way in, so it follows a visit behind
  same(c, `${n}: nothing more after that`, took.save, twice.save, LAUNCH, /^(cash|ach\..*|lab\.owned(\..*)?)$/);
  const unsaid = poorer(took.save, twice.save, LAUNCH);
  c.mark(`${n}: and nothing less`, !unsaid.length, say(unsaid));

  await crate(tab, n, store, how);
  return { old: old.save, now: now.save, took: took.save };
}

/** The crate the web version left open on the bench: the new one gives what it showed. */
async function crate(tab, n, store, how) {
  await tab.restore(store);
  const was = (await visit(tab, OLD, how)).save.lab.box?.out;
  const i = was ? was.things.findIndex((t) => t.is === 'cards') : -1;
  if (i < 0) return;
  const { id, n: cards } = was.things[i];
  const has = (save) => save.lab.core.cards?.[id] ?? 0;
  await tab.restore(store);
  const before = (await visit(tab, NEW, how)).save;
  if (!(await into(tab, NEW, 'box', how))) return tab.c.mark(`${n}: the crate on the bench`, false, 'no way in');
  await tab.c.until(`!!${TOP}.querySelector('[data-pick]')`);
  await tab.c.click(`[data-pick="${i}"]`, TOP);
  const { save } = await left(tab, how, tab.errors.length, {});
  tab.c.mark(
    `${n}: the crate opened in the web version gives the ${cards} cards it showed`,
    has(save) - has(before) === cards,
    `${was.kind}, ${id}: ${has(before)} to ${has(save)}`,
  );
}

/** A race moves these on by itself, up and down: grudges cool, a carried weapon is used up, a deal done makes way for
 *  the next. The archive's `got` is written down to the web version's own level; what counts is `paid` beside it. */
const RIDDEN = [
  LAUNCH,
  /^lab\.box\.(toward|dry|out(\..*)?|arm)$/,
  /^lab\.(sponsor\.deals|trophy\.last)(\..*)?$/,
  /^lab\.archive\.got$/,
  /^(cup|dpts|div|tier|curse|shift|hot|last|carry|feud\.beef|pit\.pace)(\..*)?$/,
];

/** new -> web -> new: what only the new one knows is back, and the lab has lost nothing on the way. */
export async function thereAndBack(tab, name, store, how) {
  const { c } = tab;
  const n = `${name}, new to the web version and back`;
  await tab.restore(store);
  await race(tab, NEW, how);
  await claim(tab, how);
  await edit(tab, NEW_THINGS, how.bridge !== false);
  await tour(tab, NEW, how); // the lab writes down what the old one will not know (src/lab/core/owned.ts)
  const was = await visit(tab, NEW, how);
  const seen = await visit(tab, OLD, how);
  c.mark(`${n}: the web version opens it`, seen.there && !seen.errors.length, seen.errors.join(' | ').slice(0, 300));
  const less = poorer(was.save, seen.save, LAUNCH, /^(garage|paint|hat)\./);
  c.mark(`${n}: only looks it has no row for are missing there`, !less.length, say(less));
  const rode = await race(tab, OLD, how);
  c.mark(
    `${n}: and rides on it`,
    rode.there && rode.save.races === seen.save.races + 1,
    rode.errors.join(' | ').slice(0, 300),
  );
  const toured = await tour(tab, OLD, how);
  c.mark(`${n}: no page error in its lab`, !toured.errors.length, toured.errors.join(' | ').slice(0, 300));
  const back = await visit(tab, NEW, how);
  c.mark(`${n}: the new one opens it again`, back.there && !back.errors.length, back.errors.join(' | ').slice(0, 300));
  const hall = await tour(tab, NEW, how);
  const gone = ['garage', 'paint', 'hat'].flatMap((k) =>
    was.save[k].owned.filter((i) => !hall.save[k].owned.includes(i)).map((i) => `${k} ${i}`),
  );
  c.mark(`${n}: every bike, paint and hat is owned again`, !gone.length, gone.join(', '));
  const lost = poorer(was.save, hall.save, ...RIDDEN, /^(garage|paint|hat)\./);
  c.mark(`${n}: nothing is less than it was`, !lost.length, say(lost));
  // the levels the new version paid are not paid again: only one the race there has reached since
  const { paid } = was.save.lab.archive;
  const more = await claim(tab, how);
  const now = more.save.lab.archive.paid;
  const twice = now === paid ? beyond(hall.save, more.save, LAUNCH, /^(cash|ach\..*|lab\.owned(\..*)?)$/) : [];
  c.mark(
    `${n}: no level is paid twice`,
    paid > 0 && now <= paid + 1 && !twice.length,
    `level ${paid}, ${rode.save.lab.archive.got} in the web version, ${now}; ${say(twice)}`,
  );
  const forgot = beyond(was.save, seen.save, LAUNCH);
  console.log(`   ${n}: while the old one is played: ${say(forgot) || 'all the same'}`);
  return { was: was.save, seen: seen.save, rode: rode.save, hall: hall.save };
}

/** Both open at once. The old one knows nothing of one page at a time (§3.3.261): what is lost is measured, not judged. */
export async function sideBySide(one, two, name, store, first, how) {
  const { c } = one;
  const other = first === OLD ? NEW : OLD;
  const n = `${name}, ${first} left open beside ${other}`;
  await one.restore(store);
  await one.open(first, 'bot&len=500', how);
  await c.until(`!!(window.__game && __game.world)`, { tries: 300 });
  const theirs = await race(two, other, how);
  c.mark(`${n}: the second tab rides`, theirs.there);
  const done = (await one.results()) || (await one.evaluate(SHOWN('#title')).catch(() => false));
  for (let i = 0; i < 6; i++) await one.beats(20), await sleep(30);
  const after = await one.save('', how.bridge !== false);
  c.mark(`${n}: the first tab goes on`, !!done && !!after);
  const last = await tour(two, NEW, how);
  c.mark(
    `${n}: the save reads in the new one`,
    last.save.races >= JSON.parse(store['pg:save']).races && !last.shut.length,
  );
  c.mark(
    `${n}: no page error`,
    !one.errors.length && !two.errors.length,
    [...one.errors, ...two.errors].join(' | ').slice(0, 300),
  );
  const lost = poorer(theirs.save, last.save, LAUNCH);
  console.log(
    `   ${n}: races ${JSON.parse(store['pg:save']).races} in the store, ${theirs.save.races} after the second tab's, ${after.races} after the first's, ${last.save.races} in the end; less than the second tab had: ${say(lost) || 'nothing'}`,
  );
  return { theirs: theirs.save, after, last: last.save };
}
