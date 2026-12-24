// G01: the lab's record in the save, the ledger over it and the class price.
import { beforeEach, describe, expect, it, vi } from 'vitest';
import { parseSave, type Save } from '../../meta';

const sent = vi.hoisted(() => [] as { name: string; data: unknown }[]);
vi.mock('../../funnel', () => ({ event: (name: string, data: unknown) => sent.push({ name, data }) }));

const { can, give, spend, takeBoxes, takeGear, TRAY } = await import('./wallet');
const { coreOf, hasPart, part } = await import('./state');
const { CLASS_PRICE, classOf, price, priceAt } = await import('./price');

const saved = (lab: unknown, more: object = {}): Save => parseSave(JSON.stringify({ v: 7, lab, ...more }));
/** What a save holds after a trip through the store. */
const again = (s: Save): Save => parseSave(JSON.stringify(s));

beforeEach(() => {
  sent.length = 0;
});

describe('the shared record', () => {
  it('starts empty, and survives the store with everything in it', () => {
    const s = parseSave(null);
    expect(coreOf(s)).toEqual({ played: 0, data: 0, cards: {}, gear: [], boxes: {} });
    give(s, { cash: 10, data: 5, cards: { r1: 2, m0: 1 }, gear: [7, 9] }, 'box');
    expect(coreOf(again(s))).toEqual({ played: 0, data: 5, cards: { r1: 2, m0: 1 }, gear: [7, 9], boxes: {} });
  });

  it('drops a broken field and keeps the rest', () => {
    const s = saved(
      {
        core: {
          played: 12,
          data: 'lots',
          cards: { r1: 3, w2: -4, m1: null, zz: 9, r3: 1.7 },
          gear: [1, 'x', -2, 3.5, 4],
        },
      },
      { played: 99 },
    );
    expect(coreOf(s)).toEqual({ played: 12, data: 0, cards: { r1: 3, r3: 1 }, gear: [1, 4], boxes: {} });
  });

  it('takes every race on record when the old count is gone or broken', () => {
    for (const core of [undefined, null, [], 'x', {}, { played: -1 }, { played: '7' }, { played: 1e300 }])
      expect(coreOf(saved({ core }, { played: 41 })).played).toBe(41);
    expect(coreOf(saved(undefined, { played: 41 })).played).toBe(41);
    expect(coreOf(saved({ core: { played: 0 } }, { played: 41 })).played).toBe(0);
  });

  it('keeps what a newer build put beside it', () => {
    const s = saved({ core: { played: 1, later: { a: 1 } }, someday: { b: 2 } });
    give(s, { data: 3 }, 'archive');
    expect(again(s).lab).toMatchObject({ core: { data: 3, later: { a: 1 } }, someday: { b: 2 } });
  });

  it('gives a department its own record once, and leaves what is there alone', () => {
    const s = saved({ core: { played: 0 }, box: { n: 3 }, gear: 'broken' });
    expect([hasPart(s, 'box'), hasPart(s, 'gear'), hasPart(s, 'rally')]).toEqual([true, false, false]);
    expect(part(s, 'box')).toEqual({ n: 3 });
    part(s, 'gear').held = [1];
    expect(again(s).lab.gear).toEqual({ held: [1] });
  });
});

describe('the ledger', () => {
  it('pays and takes, and says where it came from once a batch', async () => {
    const s = parseSave(null);
    s.cash = 100;
    give(s, { cash: 40.9, data: 10 }, 'archive');
    give(s, { data: 2, cards: { w1: 3 }, gear: [5] }, 'archive');
    give(s, { cash: 1 }, 'box.ad');
    expect(spend(s, { cash: 30, data: 4, cards: { w1: 3 } }, 'research')).toBe(true);
    expect([s.cash, coreOf(s)]).toEqual([111, { played: 0, data: 8, cards: {}, gear: [5], boxes: {} }]);
    expect(sent).toEqual([]);
    await Promise.resolve();
    expect(sent).toEqual([
      { name: 'wallet', data: { src: 'archive', cash: 40, data: 12, cards: 3, gear: 1 } },
      { name: 'wallet', data: { src: 'box.ad', cash: 1 } },
      { name: 'wallet', data: { src: 'research', cash: -30, data: -4, cards: -3 } },
    ]);
  });

  it('takes all of a price or none of it', async () => {
    const s = parseSave(null);
    s.cash = 50;
    give(s, { data: 5, cards: { r0: 1 } }, 'box');
    await Promise.resolve();
    sent.length = 0;
    for (const p of [{ cash: 51 }, { cash: 10, data: 6 }, { cash: 10, cards: { r0: 2 } }, { cards: { r1: 1 } }]) {
      expect(can(s, p)).toBe(false);
      expect(spend(s, p, 'crew')).toBe(false);
    }
    expect([s.cash, coreOf(s).data, coreOf(s).cards]).toEqual([50, 5, { r0: 1 }]);
    expect(spend(s, { gear: [1] }, 'crew')).toBe(false); // gear is never a price
    await Promise.resolve();
    expect(sent).toEqual([]);
  });

  it('never lets a broken amount into the purse, or a negative one out of it', async () => {
    const s = parseSave(null);
    const cash = s.cash;
    give(s, { cash: Number.NaN, data: -5, cards: { r1: Number.POSITIVE_INFINITY }, gear: [-1, 0.5] }, 'market');
    expect(spend(s, { cash: -100, data: -100 }, 'market')).toBe(true);
    expect([s.cash, coreOf(s)]).toEqual([cash, { played: 0, data: 0, cards: {}, gear: [], boxes: {} }]);
    await Promise.resolve();
    expect(sent).toEqual([]);
  });

  it('holds so much gear and no more, and hands it over oldest first', () => {
    const s = parseSave(null);
    give(s, { gear: Array.from({ length: TRAY + 5 }, (_, i) => i) }, 'box');
    expect(coreOf(s).gear.length).toBe(TRAY);
    expect(takeGear(s, 3)).toEqual([0, 1, 2]);
    expect(takeGear(s).length).toBe(TRAY - 3);
    const over = saved({ core: { gear: Array.from({ length: TRAY + 9 }, () => 1) } });
    give(over, { gear: [2, 3] }, 'box');
    expect(coreOf(over).gear.length).toBe(TRAY + 9); // more than fits is kept, and nothing is added
  });
});

describe('the class price', () => {
  it('goes up with the class and stops at Legend', () => {
    expect(CLASS_PRICE).toEqual([1, 1.8, 3, 5, 8.5, 14, 23]);
    const s = parseSave(null);
    const at = (reborn: number) => {
      s.reborn = reborn;
      return [classOf(s), priceAt(1000, classOf(s))];
    };
    expect([0, 1, 4, 6, 9].map(at)).toEqual([
      [0, 1000],
      [1, 1800],
      [4, 8500],
      [6, 23000],
      [6, 23000],
    ]);
  });

  it('follows what a rebuilt career is paid until the licence takes over (G10)', () => {
    const s = parseSave(null);
    const at = (reborn: number) => {
      s.reborn = reborn;
      return price(s, 1000);
    };
    expect([0, 1, 4].map(at)).toEqual([1000, 1200, 2100]);
  });

  it('is whole dollars, and class D for a class that is not a number', () => {
    expect([priceAt(333, 1), priceAt(100, Number.NaN), priceAt(100, -2)]).toEqual([599, 100, 100]);
  });

  it('holds the boxes any department gives until the test bay takes them, once', async () => {
    const s = parseSave(null);
    give(s, { boxes: { iron: 1 } }, 'archive.level');
    give(s, { boxes: { iron: 1, safe: 1, paper: -3 } }, 'archive.level');
    expect(coreOf(again(s)).boxes).toEqual({ iron: 2, safe: 1 });
    expect(spend(s, { boxes: { iron: 1 } }, 'crew')).toBe(false); // never a price
    expect(takeBoxes(s)).toEqual({ iron: 2, safe: 1 });
    expect(takeBoxes(s)).toEqual({});
    expect(coreOf(saved({ core: { boxes: { iron: 'x', safe: 2.5, gold: 4 } } })).boxes).toEqual({ safe: 2 });
    await Promise.resolve();
    expect(sent[sent.length - 1]).toEqual({ name: 'wallet', data: { src: 'archive.level', boxes: 3 } });
  });
});
