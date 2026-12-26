// G04: the road itself: what a race is worth, what a level costs, and that no level on it is empty.
import { describe, expect, it } from 'vitest';
import { HATS, PAINTS } from '../../shop';
import { LEVEL_HATS } from '../../wardrobe';
import { LEVEL_PAINTS } from '../../wardrobeMore';
import { costOf, type Gift, giftAt, LAST_LOOK, newXp, standAt, totalTo, xpOf } from './road';

const cards = (g: Gift): number => g.cards ?? 0;

describe('xp', () => {
  it('counts the finish, the place, knockdowns up to ten and falls up to eight', () => {
    expect(xpOf({ place: 1, kos: 0, falls: 0 }, 1)).toBe(110);
    expect(xpOf({ place: 8, kos: 3, falls: 2 }, 1)).toBe(50 + 5 + 15 + 6);
    expect(xpOf({ place: 1, kos: 99, falls: 99 }, 1)).toBe(50 + 60 + 50 + 24);
    expect(xpOf({ place: 0, kos: 0, falls: 1 }, 1)).toBe(53); // the launch has no place
  });

  it('is half for the side modes', () => {
    for (const r of [
      { place: 1, kos: 10, falls: 8 },
      { place: 5, kos: 2, falls: 0 },
    ])
      expect(xpOf(r, 0.5)).toBe(xpOf(r, 1) / 2);
  });
});

describe('levels', () => {
  it('cost what the design says, up to 1,000, without a last one', () => {
    expect([1, 2, 3, 4, 5, 6, 7, 8, 9, 10].map(costOf)).toEqual([40, 60, 80, 100, 130, 160, 200, 240, 280, 320]);
    expect([26, 27, 28, 5000].map(costOf)).toEqual([960, 1000, 1000, 1000]);
  });

  it('stand where their xp puts them, at any height', () => {
    for (const n of [1, 2, 9, 26, 27, 28, 60, 400]) {
      expect(standAt(totalTo(n)), `${n}`).toEqual({ lv: n, have: 0, cost: costOf(n) });
      if (n > 1) expect(standAt(totalTo(n) - 1), `${n}`).toMatchObject({ lv: n - 1, have: costOf(n - 1) - 1 });
    }
  });

  it('move by half a bar at least in each of the first twenty races, even for the last one home', () => {
    let xp = 0;
    for (let race = 1; race <= 20; race++) {
      const a = standAt(xp);
      xp += newXp(xpOf({ place: 8, kos: 0, falls: 0 }, 1), a.lv, race);
      const b = standAt(xp);
      expect(b.lv > a.lv || b.have - a.have >= a.cost / 2, `race ${race}`).toBe(true);
    }
    expect(newXp(45, 20, 21)).toBe(45);
  });
});

describe('the road', () => {
  it('gives something at every level, for ever', () => {
    expect(giftAt(1, 0)).toEqual({});
    for (let n = 2; n <= 200; n++) expect(Object.keys(giftAt(n, 0)).length, `${n}`).toBeGreaterThan(0);
  });

  it('gives an iron crate every fifth level and something of its own every tenth up to sixty', () => {
    for (let n = 15; n <= 200; n += 5) expect(giftAt(n, 0).boxes?.iron, `${n}`).toBe(1);
    const own = [10, 20, 30, 40, 50, 60].map((n) => {
      const g = giftAt(n, 0);
      return g.free ?? g.mark ?? (g.look && `${g.look.k}${g.look.i}`);
    });
    expect(own).toEqual(['pan', 'hat21', 'slot', 'gear', 'paint22', 'title']);
  });

  it('gives eleven cards at most over the first ten levels, the two for a cart already owned among them', () => {
    let sum = 2;
    for (let n = 2; n <= 10; n++) sum += cards(giftAt(n, 0));
    expect(sum).toBeLessThanOrEqual(11);
  });

  it('gives each of its looks once, and only looks kept for it', () => {
    // a level twice in the list would lose the later look: the count says there is none
    const looks = Array.from({ length: LAST_LOOK + 1 }, (_, n) => giftAt(n, 0).look).filter((l) => l !== undefined);
    expect(looks).toHaveLength(LEVEL_HATS.length + 94);
    expect(looks.filter((l) => l.k === 'hat').map((l) => l.i)).toEqual([...LEVEL_HATS]);
    expect(looks.filter((l) => l.k === 'paint').map((l) => l.i)).toEqual([...LEVEL_PAINTS]);
    for (const l of looks) expect((l.k === 'hat' ? HATS : PAINTS)[l.i]).toBeDefined();
  });

  it('grows with the class past the sixtieth', () => {
    // a look is on top of what the ten levels give over and over
    const plain = (n: number, cls: number): Gift => ({ ...giftAt(n, cls), look: undefined });
    const at = (cls: number) => Array.from({ length: 10 }, (_, i) => plain(61 + i, cls));
    const sum = (gs: Gift[], f: (g: Gift) => number) => gs.reduce((a, g) => a + f(g), 0);
    expect(sum(at(3), cards)).toBeGreaterThan(sum(at(0), cards));
    expect(sum(at(3), (g) => g.data ?? 0)).toBeGreaterThan(sum(at(0), (g) => g.data ?? 0));
    expect(at(2)).toEqual(Array.from({ length: 10 }, (_, i) => plain(71 + i, 2)));
  });
});
