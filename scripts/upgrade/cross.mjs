// §3.3.257: the ways a save crosses between the two versions. Each returns what it saw, and marks what must hold
// as checkpoints on the tab's own `Checks`. `how.from` is the version it comes from (./versions.mjs, r65 unless
// said); what is asked of the lab of one that has it already is in ./web.mjs (§3.3.266).

import { sleep } from '../smoke/browser.mjs';
import { SHOWN } from '../smoke/checks.mjs';
import { LAUNCH, beyond, diff, say } from './diff.mjs';
import { PG } from './page.mjs';
import { edit } from './saves.mjs';
import { NEW, OLD } from './tab.mjs';
import { NOW_OPEN, R65 } from './versions.mjs';

const BOT = 'bot&len=500';
const DEPTS = `document.querySelector('.overlay.morepage .dept')`;

/** Come back to the title card and let everything that follows it load; the save as that visit left it. */
export async function visit(tab, build, how, query = 'len=500') {
  const from = tab.errors.length;
  await tab.open(build, query, how);
  const there = await tab.title();
  for (let i = 0; i < 10; i++) await tab.beats(12), await sleep(30);
  return { there, save: await tab.save('', how?.bridge !== false), errors: tab.errors.slice(from) };
}

/** The bot rides one race from the boot to its results. */
export async function race(tab, build, how) {
  const from = tab.errors.length;
  await tab.open(build, BOT, how);
  const there = await tab.results();
  for (let i = 0; i < 6; i++) await tab.beats(20), await sleep(30);
  return { there, save: await tab.save('', how?.bridge !== false), errors: tab.errors.slice(from) };
}

/** The new version's test lab, opened from the card. */
export async function lobby(tab, how) {
  const from = tab.errors.length;
  await tab.open(NEW, 'len=500', how);
  await tab.title();
  await tab.c.click('#titleinfo .morego');
  const there = await tab.c.until(`!!${DEPTS}`, { tries: 200 });
  for (let i = 0; i < 8; i++) await tab.beats(12), await sleep(30);
  return { there, save: await tab.save('', how?.bridge !== false), errors: tab.errors.slice(from) };
}

export const same = (c, name, a, b, ...ok) => {
  const left = beyond(a, b, ...ok);
  c.mark(name, a !== null && b !== null && !left.length, say(left));
  return left;
};

/** old -> new: nothing of the player's is gone, what the lab owes comes once, the backup is good. */
export async function forward(tab, name, store, how = {}) {
  const { c } = tab;
  const from = how.from ?? R65;
  const n = `${name}, ${from.name} to new`;
  const bridge = how.bridge !== false;
  await tab.restore(store);
  const stay = await visit(tab, OLD, how); // what one more visit to the old one would have changed
  await tab.restore(store);
  const came = await visit(tab, NEW, how);
  c.mark(`${n}: the title stands`, came.there && stay.there);
  c.mark(`${n}: no page error`, !came.errors.length, came.errors.join(' | ').slice(0, 300));
  // a pack that was owed is given by both; the new one also keeps the order's number (`mon.paid`)
  same(c, `${n}: every field as ${from.name} left it`, stay.save, came.save, LAUNCH, ...from.may);
  const shut = Object.entries(from.open).filter(([k, at]) => stay.save.races >= at && !came.save.open.includes(k));
  const { races } = stay.save;
  c.mark(
    `${n}: every door that was open still is`,
    shut.every(([k]) => races >= NOW_OPEN[k]),
    shut.filter(([k]) => races < NOW_OPEN[k]).join(' '),
  );
  const all = await tab.store();
  const own = (k) => /save(_bak|_broken)?$|^dummy-brawl-v1|^test:/.test(k);
  const lost = Object.keys(store).filter((k) => !own(k) && all[k] !== store[k]);
  c.mark(`${n}: the keys beside the save are as they were`, !lost.length, lost.join(' '));
  const bak = await tab.save('_bak', bridge);
  // a clock that was ahead and is right again (scripts/upgrade/webSaves.mjs, `upper`): the web version's own backup
  // is the newer of the two already, and stays (T01, src/saveBoot.ts)
  const stays = from.lab && all[bridge ? 'pg:save_bak' : 'dummy-brawl-v1-bak'] === store['pg:save_bak'];
  c.mark(`${n}: the backup reads and is no newer`, !!bak && (bak.at <= came.save.at || stays));

  const again = await visit(tab, NEW, how);
  const third = await visit(tab, NEW, how);
  same(c, `${n}: a refresh changes nothing`, came.save, again.save, LAUNCH);
  same(c, `${n}: nor does the next`, again.save, third.save, LAUNCH);

  const raced = await race(tab, NEW, how);
  c.mark(`${n}: a race to its results`, raced.there);
  const back = await visit(tab, NEW, how);
  // a medal the lab's own gifts have earned (three paints, say) is handed over at the next launch, and then no more
  const medals = back.save.ach.filter((a) => !raced.save.ach.includes(a));
  same(
    c,
    `${n}: coming back pays nothing${medals.length ? ` but for ${medals}` : ''}`,
    raced.save,
    back.save,
    LAUNCH,
    ...(medals.length ? [/^(cash|ach\..*)$/] : []),
  );
  if (medals.length) same(c, `${n}: and that once`, back.save, (await visit(tab, NEW, how)).save, LAUNCH);
  let hall = null;
  if (!from.lab && back.save.races >= 4) {
    hall = await lobby(tab, how);
    c.mark(`${n}: the lab opens`, hall.there);
    const { played, data, cards } = hall.save.lab.core;
    c.mark(
      `${n}: the lab's back pay is there`,
      data > 0 && (played < 100 || !!Object.keys(cards ?? {}).length),
      `${played} races: ${data} data, ${JSON.stringify(cards)}`,
    );
    const twice = await lobby(tab, how);
    same(c, `${n}: the lab's back pay comes once`, hall.save, twice.save, LAUNCH);
    c.mark(
      `${n}: no page error in the lab`,
      !hall.errors.length && !twice.errors.length,
      [...hall.errors, ...twice.errors].join(' | ').slice(0, 300),
    );
  }
  c.mark(`${n}: no page error in a race`, !raced.errors.length, raced.errors.join(' | ').slice(0, 300));
  return { stay: stay.save, came: came.save, raced: raced.save, hall: hall?.save ?? null };
}

/** The main slot the old one left is broken off half way: the new one opens the backup it kept. */
export async function broken(tab, name, store, how = {}) {
  const { c } = tab;
  const bridge = how.bridge !== false;
  const [key, bak, bad] = bridge
    ? [`${PG}save`, `${PG}save_bak`, `${PG}save_broken`]
    : ['dummy-brawl-v1', 'dummy-brawl-v1-bak', 'dummy-brawl-v1-broken'];
  await tab.restore({ ...store, [key]: store[key].slice(0, 200) });
  const came = await visit(tab, NEW, how);
  const from = how.from ?? R65;
  const n = `${name}, a broken slot`;
  c.mark(
    `${n}: opens from ${from.name}'s backup`,
    came.there && came.save?.races === JSON.parse(store[bak]).races,
    `races ${came.save?.races}`,
  );
  c.mark(`${n}: the broken text is kept aside`, (await tab.store())[bad] === store[key].slice(0, 200));
  c.mark(`${n}: no page error`, !came.errors.length, came.errors.join(' | ').slice(0, 300));
  return came.save;
}

/** What only the new version has, on a save it wrote: put there by hand, then read and written by it. */
export const NEW_THINGS = `(s) => ({ ...s,
  cash: 2_000_000,
  garage: { cur: 6, owned: [...new Set([...s.garage.owned, 6, 10])] },
  paint: { cur: 60, owned: [...new Set([...s.paint.owned, 5, 60, 100, 109, 128])] },
  hat: { cur: 25, owned: [...new Set([...s.hat.owned, 3, 25])] },
  carry: 'hammer',
  mon: { ...s.mon, toCheck: [{ p: 'cash_pack_large', d: { id: 'cash_pack_large' }, t: Math.round(Date.now() / 1000) }] },
})`;

/** new -> r65 -> new: r65 opens it, plays on it, and hands it back. */
export async function thereAndBack(tab, name, store, how = {}) {
  const { c } = tab;
  const n = `${name}, new to r65 and back`;
  await tab.restore(store);
  await race(tab, NEW, how);
  await lobby(tab, how);
  await edit(tab, NEW_THINGS, how.bridge !== false);
  await lobby(tab, how); // the lab writes down what r65 will not know (src/lab/core/owned.ts)
  const was = await visit(tab, NEW, how);
  const seen = await visit(tab, OLD, how);
  c.mark(`${n}: r65 opens it`, seen.there);
  c.mark(`${n}: no page error in r65`, !seen.errors.length, seen.errors.join(' | ').slice(0, 300));
  const rode = await race(tab, OLD, how);
  c.mark(
    `${n}: r65 rides on it`,
    rode.there && rode.save.races === seen.save.races + 1,
    rode.errors.join(' | ').slice(0, 300),
  );
  const back = await visit(tab, NEW, how);
  c.mark(`${n}: the new one opens it again`, back.there && !back.errors.length, back.errors.join(' | ').slice(0, 300));
  same(c, `${n}: the lab is whole`, was.save.lab, back.save.lab);
  c.mark(`${n}: the save is still the new one's`, back.save.v === was.save.v, `v ${back.save.v}`);
  const hall = await lobby(tab, how);
  const gone = ['garage', 'paint', 'hat'].flatMap((k) =>
    was.save[k].owned.filter((i) => !hall.save[k].owned.includes(i)).map((i) => `${k} ${i}`),
  );
  c.mark(`${n}: every bike, paint and hat is owned again`, !gone.length, gone.join(', '));
  return {
    was: was.save,
    seen: seen.save,
    rode: rode.save,
    back: back.save,
    hall: hall.save,
    lost: beyond(was.save, seen.save, LAUNCH),
  };
}

/** Both open at once: `first` has the version on the card and is left there while the other plays; then it plays too. */
export async function sideBySide(one, two, name, store, first, how = {}) {
  const { c } = one;
  const other = first === OLD ? NEW : OLD;
  const n = `${name}, ${first} left open beside ${other}`;
  await one.restore(store);
  await one.open(first, BOT, how);
  await c.until(`!!(window.__game && __game.world)`, { tries: 300 });
  const theirs = await race(two, other, how);
  c.mark(`${n}: the second tab rides`, theirs.there);
  // the new one's next launch is the first that puts a save with the lab in it in the backup slot
  if (other === NEW) await lobby(two, how);
  const done = await one.results();
  for (let i = 0; i < 6; i++) await one.beats(20), await sleep(30);
  const after = await one.save('', how.bridge !== false);
  c.mark(`${n}: the first tab rides on`, done && !!after);
  const last = await visit(two, NEW, how);
  c.mark(
    `${n}: the save reads in the new one`,
    last.there && last.save.races >= JSON.parse(store[how.bridge === false ? 'dummy-brawl-v1' : `${PG}save`]).races,
  );
  // r65 has no lab to write: the new one takes it from the backup (src/saveBoot.ts)
  if (other === NEW && !(how.from ?? R65).lab) same(c, `${n}: the lab is the backup's`, theirs.save.lab, last.save.lab);
  c.mark(
    `${n}: no page error`,
    !one.errors.length && !two.errors.length,
    [...one.errors, ...two.errors].join(' | ').slice(0, 300),
  );
  return { theirs: theirs.save, after, last: last.save };
}

export { diff, SHOWN };
