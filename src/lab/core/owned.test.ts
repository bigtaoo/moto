// §3.3.257: a save of this version read and written by r65 (a release taken back, or a page left open since before
// it) and opened here again. r65 keeps `lab` whole, as a field it does not know; from the lists it does know it
// drops every ride, paint and hat past the end of its own tables.
import { describe, expect, it } from 'vitest';
import { LOOKS, parseSave, type Save } from '../../meta';
import { VEHICLES } from '../../sim/ladder';
import { keepOwned } from './owned';

/** How long r65's tables are (its src/meta.ts LOOKS and src/sim/ladder.ts VEHICLES). */
const R65 = { garage: 6, paint: 21, hat: 20 } as const;

/** What r65 makes of the save on its first write. */
function throughR65(save: Save): Save {
  const s = JSON.parse(JSON.stringify(save)) as Save;
  for (const k of ['garage', 'paint', 'hat'] as const) {
    s[k].owned = s[k].owned.filter((i) => i < R65[k]);
    if (!s[k].owned.includes(s[k].cur)) s[k].cur = 0;
  }
  return parseSave(JSON.stringify(s));
}

const rich = (): Save =>
  parseSave(
    JSON.stringify({
      v: 7,
      races: 60,
      garage: { cur: 6, owned: [0, 2, 6, 10] },
      paint: { cur: 60, owned: [0, 5, 60, 100] },
      hat: { cur: 25, owned: [0, 3, 25] },
    }),
  );
const lists = (s: Save) => [s.garage.owned, s.paint.owned, s.hat.owned].map((l) => [...l].sort((a, b) => a - b));

describe('what the player owns', () => {
  it('comes back after r65 has written the save', () => {
    const save = rich();
    const had = lists(save);
    keepOwned(save);
    const back = throughR65(save);
    expect(lists(back)).not.toEqual(had);
    expect(keepOwned(back)).toBe(true);
    expect(lists(back)).toEqual(had);
    // and what is worn is for the player to put on again: nothing is changed on them
    expect(back.garage.cur).toBe(0);
  });

  it('comes back whole: every ride, paint and hat this version has', () => {
    const upTo = (n: number) => Array.from({ length: n }, (_, i) => i);
    const save = rich();
    save.garage.owned = upTo(VEHICLES.length);
    save.paint.owned = upTo(LOOKS.paint);
    save.hat.owned = upTo(LOOKS.hat);
    keepOwned(save);
    const back = throughR65(save);
    expect(back.paint.owned).toHaveLength(R65.paint);
    keepOwned(back);
    expect(lists(back)).toEqual([upTo(VEHICLES.length), upTo(LOOKS.paint), upTo(LOOKS.hat)]);
  });

  it('is noted once, and asks for no write when nothing is new', () => {
    const save = rich();
    expect(keepOwned(save)).toBe(true);
    expect(keepOwned(save)).toBe(false);
    save.paint.owned.push(70);
    expect(keepOwned(save)).toBe(true);
    expect(keepOwned(save)).toBe(false);
  });

  it('keeps what was bought on r65 in between', () => {
    const save = rich();
    keepOwned(save);
    const back = throughR65(save);
    back.garage.owned.push(4);
    keepOwned(back);
    expect(lists(back)[0]).toEqual([0, 2, 4, 6, 10]);
    expect(lists(parseSave(JSON.stringify(back)))).toEqual(lists(back));
  });

  it('gives nothing for a note that is junk or out of the tables', () => {
    for (const junk of [7, 'x', [], { garage: 'all', paint: [1.5, -1, 999, null], hat: [29] }]) {
      const save = parseSave(JSON.stringify({ v: 7, races: 9, lab: { owned: junk } }));
      keepOwned(save);
      expect(lists(save)).toEqual([[0], [0], [0]]);
    }
  });

  it('leaves a new player no note at all', () => {
    const save = parseSave(null);
    expect(keepOwned(save)).toBe(false);
    expect(save.lab.owned).toBeUndefined();
  });
});
