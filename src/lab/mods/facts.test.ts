// G06: the page's numbers are the race's. For every thing at every star, what `factsOf` says it is now and will be
// after is what the block the race takes says.
import { describe, expect, it } from 'vitest';
import { parseSave, type Save } from '../../meta';
import { through } from '../../sim/build';
import { felt, toBuild, total } from '../core/build';
import type { CardId } from '../core/state';
import { factsOf, firstOf, type Line } from './facts';
import { costOf, plate, plateCash, raise, rules } from './rules';
import { MOST_STARS, STAR_CARDS, starsOf } from './stars';
import { isRide, ITEMS, numberOf, PLATE, RIDES, WEAPONS } from './table';

const make = (id: CardId, n: number, more: object = {}): Save =>
  parseSave(
    JSON.stringify({
      v: 7,
      reborn: 6,
      races: 30,
      cash: 1e6,
      garage: { owned: RIDES.map((_, i) => i), cur: isRide(id) ? numberOf(id) : 0 },
      carry: isRide(id) ? null : WEAPONS[numberOf(id)].kind,
      lab: { core: { cards: { [id]: 999 } }, mods: { stars: { [id]: n } } },
      ...more,
    }),
  );
const block = (save: Save) => toBuild(total([rules.add?.(save, 0) ?? {}]), 0, 1000);

/** What the block says for one line. */
const inBlock = (b: ReturnType<typeof block>, key: Line['key'], n: number, id: CardId): [number, number] => {
  if (key === 'packed') return [b.arms?.[WEAPONS[numberOf(id)].kind]?.dealt ?? b.dealt, felt(1000 + n, 1000)];
  if (key === 'defence') return [b.taken, through(felt(1000 + n, 1000))];
  return [key === 'top' ? b.top : b[key] - 1000, n];
};

describe('the page’s numbers', () => {
  it.each(ITEMS)('%s: now and after are the block’s, at every star', (id) => {
    for (let n = 1; n <= MOST_STARS; n++) {
      const s = make(id, n);
      const f = factsOf(s, id);
      expect(f).toMatchObject({ stars: n, used: true, owned: true, plates: 0, can: true });
      expect(f.lines.length).toBeGreaterThan(0);
      const was = block(s);
      for (const l of f.lines) {
        const [is, said] = inBlock(was, l.key, l.now, id);
        expect(is, `${l.key} ${n}`).toBe(said);
      }
      const last = n === MOST_STARS;
      expect([f.need, f.cash, f.have]).toEqual(
        last ? [PLATE.cards, plateCash(s, 1), 999] : [STAR_CARDS[n - 1], costOf(id, n + 1).cash, 999],
      );
      expect(last ? plate(s, id) : raise(s, id)).toBe(true);
      const now = block(s);
      // a plate is one number, a star all of them
      expect(f.lines.filter((l) => l.after !== null)).toHaveLength(last ? 1 : f.lines.length);
      for (const l of f.lines) {
        if (l.after === null) {
          expect(inBlock(now, l.key, l.now, id)[0]).toBe(inBlock(was, l.key, l.now, id)[0]);
          continue;
        }
        const [is, said] = inBlock(now, l.key, l.after, id);
        expect(is, `${l.key} ${n} then`).toBe(said);
        expect(l.after).toBeGreaterThan(l.now);
      }
    }
  });

  it.each(RIDES.map((_, i) => `r${i}` as const))('%s: the third and the fifth star are the block’s knacks', (id) => {
    for (let n = 1; n <= MOST_STARS; n++) {
      const [third, fifth] = factsOf(make(id, n), id).traits;
      const b = block(make(id, n));
      expect(b.knack[third.perk] ?? 1000).toBe(1000 + (third.has ? third.more : 0));
      expect(b.perk2).toBe(fifth.has ? fifth.perk : null);
    }
  });

  it.each(WEAPONS.map((_, i) => `w${i}` as const))(
    '%s: the third and the fifth star are the block’s effects (G17)',
    (id) => {
      const kind = WEAPONS[numberOf(id)].kind;
      for (let n = 1; n <= MOST_STARS; n++) {
        const { extras, traits } = factsOf(make(id, n), id);
        expect(traits).toEqual([]);
        expect(new Set(extras.map((x) => x.star))).toEqual(new Set([3, 5]));
        const has = extras.filter((x) => x.has).map((x) => x.fx);
        expect(Object.keys(block(make(id, n)).arms?.[kind]?.fx ?? {}).sort()).toEqual([...new Set(has)].sort());
        for (const x of extras) expect(x.n).toBeGreaterThan(0);
      }
    },
  );

  it('has nothing more to sell at the last plate a save may hold (G22)', () => {
    const s = make('w2', 6, { lab: { core: { cards: { w2: 999 } }, mods: { stars: { w2: 6 }, plates: { w2: 150 } } } });
    const f = factsOf(s, 'w2');
    expect(f).toMatchObject({ plates: 150, need: 0, cash: 0, can: false });
    expect(f.lines).toEqual([{ key: 'packed', now: 1750, after: null }]);
  });

  it('a thing not in use says so', () => {
    const s = make('w2', 5, { garage: { owned: [0, 1], cur: 0 } });
    expect(factsOf(s, 'r1')).toMatchObject({ used: false, owned: true, can: false, have: 0, need: 4 });
    expect(factsOf(s, 'r4')).toMatchObject({ used: false, owned: false, can: false });
  });
});

describe('what the page opens on', () => {
  it('is what can be raised, the thing in use before the others, else the ride in use', () => {
    const cards = (c: object, stars = {}) => ({ lab: { core: { cards: c }, mods: { stars } } });
    expect(firstOf(make('r2', 1, cards({ r2: 4, r0: 4 })), ITEMS)).toBe('r2');
    expect(firstOf(make('w1', 1, cards({ w1: 4, w0: 4 })), ITEMS)).toBe('w1');
    expect(firstOf(make('r2', 1, cards({ w5: 4, w6: 4 })), ITEMS)).toBe('w5');
    expect(firstOf(make('r2', 1, cards({})), ITEMS)).toBe('r2');
    expect(firstOf(make('r2', 1, cards({})), ['w0'])).toBe('w0');
    expect(starsOf(make('r2', 1, cards({})), 'r2')).toBe(1);
  });
});
