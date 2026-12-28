// G05: when crates come, that one looked at stays as it was, and what taking pays. Through the real lab, with a
// stand-in for the mod bay: ready or not.
import { beforeEach, describe, expect, it, vi } from 'vitest';
import { type RaceSummary, settleRace } from '../../career';
import { parseSave, type Save } from '../../meta';
import { ROSTER } from '../../sim/config';
import { DIVISIONS } from '../../sim/ladder';
import type { World } from '../../sim/world';
import type { RaceKind, Shell } from '../core/dept';
import { coreOf, hasPart } from '../core/state';
import { price } from '../core/price';
import { give } from '../core/wallet';
import { pack, type Piece, roll, unpack } from '../gear/piece';
import { storeOf } from '../gear/store';
import { LINES_AT } from '../gear/table';

const h = vi.hoisted(() => ({ events: [] as [string, Record<string, unknown>][] }));
vi.mock('../../funnel', () => ({ event: (n: string, m: Record<string, unknown>) => h.events.push([n, m]) }));

const { Lab } = await import('../core/run');
const { bayOf } = await import('./bay');
const { draw, envOf } = await import('./draw');
const { CARDS, CARDS_WAS, CASH, DATA } = await import('./table');
const { bench, collect, progress, rules, take, waiting } = await import('./rules');

const BOX: Shell = { id: 'box', rules: () => Promise.resolve({ rules }) };
const MODS: Shell = { id: 'mods' };
const lab = new Lab([BOX, MODS]);

beforeEach(() => {
  h.events.length = 0;
});

const again = (s: Save): Save => parseSave(JSON.stringify(s));
/** A race with the player in `place` and nothing else going on. */
function summary(place: number): RaceSummary {
  const places = [place];
  for (let p = 1; places.length <= ROSTER.length; p++) if (p !== place) places.push(p);
  const none = Array(ROSTER.length + 1).fill(0);
  const pay = { kos: 0, grudgeKos: 0, shoves: 0, nearPay: 0, chainPay: 0, fines: 0, grudges: [] };
  return { place, places, ...pay, koPlayer: none, koByPlayer: none };
}
/** One race as src/raceEnd.ts settles it: the career, then the lab. */
async function race(s: Save, kind: RaceKind = 'cup', place = 5, weapon: string | null = null, l = lab): Promise<Save> {
  const [divIndex, div] = [s.div, { tier: s.tier }];
  if (kind === 'cup') settleRace(s, summary(place));
  else s.races++;
  await l.settle(s, kind, { w: { divIndex, div, player: { weapon, place } } as World, falls: 0, paid: 0 }, 1);
  return s;
}
const have = (s: Save) => Object.values(bayOf(s).have).join(' ');

describe('cardboard crates', () => {
  it('start with the second race, and come with every third after it', async () => {
    const s = parseSave(null);
    await race(s);
    expect([hasPart(s, 'box'), waiting(s)]).toEqual([false, 0]);
    const got = [];
    for (let r = 2; r <= 11; r++) {
      await race(s);
      got.push(waiting(s));
    }
    expect(got).toEqual([1, 1, 1, 2, 2, 2, 3, 3, 3, 4]);
  });

  it('are there after the second race whatever that race was', async () => {
    for (const kind of ['cup', 'free', 'daily', 'dummy'] as RaceKind[]) {
      const s = await race(parseSave(null));
      expect(waiting(await race(s, kind)), kind).toBe(1);
    }
  });

  it('take five races outside the cup where three of its own do (§3.3.212)', async () => {
    const s = parseSave(null);
    await race(await race(s));
    for (let i = 0; i < 4; i++) await race(s, 'free');
    expect([waiting(s), progress(s)]).toEqual([1, { left: 1, done: 2.6 }]);
    await race(s, 'free');
    expect([waiting(s), progress(s)]).toEqual([2, { left: 3, done: 0.25 }]);
  });

  it('give an old career one to start with, not one for every race it ran', () => {
    const s = parseSave(JSON.stringify({ v: 7, races: 300, played: 300 }));
    expect(lab.open(s, 'box', 1)).toBe(true);
    rules.first?.(s, 300);
    expect(have(s)).toBe('1 0 0');
  });
});

describe('the crates a cup brings', () => {
  /** A whole cup from division `div`, in `place` every race. */
  const cup = async (over: Partial<Save>, place: number): Promise<{ s: Save; rank: number; title: boolean }> => {
    const s = Object.assign(await race(await race(parseSave(null))), over);
    s.cup = { ...s.cup, race: 0, pts: s.cup.pts.map(() => 0), of: undefined };
    bayOf(s).have = { paper: 0, iron: 0, safe: 0 };
    const titles = s.titles;
    let end = null;
    for (let r = 0; r < 4; r++) {
      const before = JSON.stringify(s);
      await race(s, 'cup', place);
      if (r === 3) end = settleRace(parseSave(before), summary(place)).end;
      else expect(bayOf(s).have.iron).toBe(0);
    }
    return { s, rank: end?.rank ?? 0, title: s.titles > titles };
  };

  it('are an iron one for the top three and a safe with it for the title, in every season', async () => {
    const last = DIVISIONS.length - 1;
    let seen = '';
    for (const over of [{ div: 0 }, { div: last, tier: 0 }, { div: last, tier: 9 }, { div: last, tier: 9, endless: 3 }])
      for (const gate of [0, 1])
        for (const place of [1, 2, 3, 4, 7]) {
          const from = parseSave(JSON.stringify({ v: 7, ...over, gate }));
          const { s, rank, title } = await cup({ div: from.div, tier: from.tier, endless: from.endless, gate }, place);
          const { iron, safe } = bayOf(s).have;
          expect([iron, safe], JSON.stringify({ over, gate, place })).toEqual([rank <= 3 ? 1 : 0, title ? 1 : 0]);
          // G12: a title brings a piece of gear besides
          expect(coreOf(s).gear).toHaveLength(title ? 1 : 0);
          seen += `${iron}${safe} `;
        }
    for (const kind of ['00', '10', '11']) expect(seen).toContain(kind);
  });
});

describe('the piece a title brings (§3.3.212)', () => {
  /** A title won in licence class `cls`, with `lv` and `worn` in the gear store; the pieces it brought. */
  const won = async (cls: number, worn: (number | null)[] | null, tier = 2): Promise<Piece[]> => {
    const div = DIVISIONS.length - 1;
    const s = parseSave(JSON.stringify({ v: 7, reborn: cls, races: 60, played: 60, tier, div }));
    lab.open(s, 'box', 1);
    bayOf(s); // how many titles there were
    if (worn) {
      const on = (q: number, slot: number): number =>
        pack({ slot, set: 0, q, lines: Array.from({ length: LINES_AT[q] }, (_, i) => i), washes: 0 });
      storeOf(s).worn = worn.map((q, slot) => (q === null ? null : on(q, slot)));
    }
    s.cup = { ...s.cup, race: 3, pts: s.cup.pts.map((_, i) => (i ? 0 : 900)), of: undefined };
    await race(s, 'cup', 1);
    return (worn ? storeOf(s).bag : coreOf(s).gear).map(unpack) as Piece[];
  };

  it('is as good as the class, up to mythic, and for the slot that needs it most', async () => {
    for (const cls of [1, 2, 3, 4, 5, 6]) {
      const [p] = await won(cls, [3, 3, 1, 3, 0, 3]);
      expect(p.slot, `${cls}`).toBe(4);
      expect(p.q, `${cls}`).toBeGreaterThanOrEqual(Math.min(5, cls));
      expect(p.lines).toHaveLength(LINES_AT[p.q]);
    }
    // an empty slot before a poor piece
    expect((await won(2, [0, 0, 0, null, 0, 0]))[0].slot).toBe(3);
  });

  it('is as many as the class and the season say, the second for the next slot (§3.3.220, §3.3.247)', async () => {
    const counts = [
      [1, 1, 1],
      [1, 2, 3],
      [3, 3, 2],
      [5, 3, 3],
      [4, 3, 2],
      [2, 1, 1],
      [2, 5, 6],
    ];
    for (const [cls, row] of counts.entries())
      for (const [tier, n] of row.entries()) {
        const got = await won(cls, [6, 6, 1, 6, 0, 6], tier);
        expect(got, `${cls} ${tier}`).toHaveLength(n);
        if (!cls) continue; // any piece, for any slot
        expect(
          got.slice(0, 2).map((p) => p.slot),
          `${cls} ${tier}`,
        ).toEqual([4, 2].slice(0, n));
        for (const p of got) expect(p.q).toBeGreaterThanOrEqual(Math.min(5, cls));
      }
  });

  it('is any piece in class D, and one at least of its class before the gear store opens', async () => {
    expect((await won(0, null))[0].q).toBe(0);
    expect((await won(3, null))[0].q).toBeGreaterThanOrEqual(3);
  });
});

describe('a crate on the bench', () => {
  const two = async () => race(await race(parseSave(null)));

  it('is the same after a reload, whether the save was stored in between or not', async () => {
    const s = await two();
    const env = envOf(s, 1, lab);
    const unseen = again(s);
    const seen = bench(s, env);
    expect(seen?.fresh).toBe(true);
    expect(bench(unseen, env)?.out).toEqual(seen?.out); // left before it was stored
    expect(bench(again(s), env)).toEqual({ out: seen?.out, fresh: false });
  });

  it('stays the one it was when the pool changes, or a better one comes', async () => {
    const s = await two();
    const was = structuredClone(bench(s, { cards: true, extra: 0 })?.out);
    s.garage.owned = [0, 1, 2, 3];
    give(s, { boxes: { safe: 1 } }, 'rally');
    collect(s);
    expect(bench(s, { cards: true, extra: 5 })?.out).toEqual(was);
    take(s, 0);
    expect(bench(s, { cards: true, extra: 0 })?.out.kind).toBe('safe'); // and then the best one first
  });

  it('has cards only once the mod bay is built and open', async () => {
    const s = await two();
    const now = (l: InstanceType<typeof Lab>) => envOf(s, 1, l).cards;
    expect([now(lab), now(new Lab([BOX]))]).toEqual([false, false]); // it opens with the fourth race
    await race(await race(s));
    expect([now(lab), now(new Lab([BOX]))]).toEqual([true, false]);
  });

  it('takes the extra cards of the departments', async () => {
    const more: Shell = {
      id: 'archive',
      rules: () => Promise.resolve({ rules: { add: () => ({ boxCards: 3 }) } }),
    };
    const l = new Lab([more, BOX, MODS]);
    await l.preload();
    expect(envOf(Object.assign(await two(), { races: 50 }), 1, l).extra).toBe(3);
  });
});

describe('taking', () => {
  const open = async (): Promise<Save> => {
    const s = await race(await race(parseSave(null)));
    bench(s, { cards: true, extra: 0 });
    h.events.length = 0;
    return s;
  };

  it('pays the one thing picked, once, and reports the crate', async () => {
    const s = await open();
    const [cards] = bayOf(s).out?.things ?? [];
    const cash = s.cash;
    expect(take(s, 0)).toHaveLength(1);
    expect(coreOf(s).cards).toEqual({ [cards.id ?? '']: 4 });
    expect([s.cash - cash, coreOf(s).data, waiting(s), bayOf(s).no]).toEqual([0, 0, 0, 1]);
    expect(take(s, 0)).toBeNull();
    await Promise.resolve();
    expect(h.events[0]).toEqual([
      'box_open',
      { kind: 'paper', no: 0, pick: 'cards', id: cards.id, n: 4, mine: cards.id === 'r0' ? 1 : 0, left: 0 },
    ]);
    expect(h.events[1]).toEqual(['wallet', { src: 'box', cards: 4 }]);
  });

  it('pays all three for the ad', async () => {
    const s = await open();
    const cash = s.cash;
    expect(take(s, 'all')).toHaveLength(3);
    expect([s.cash - cash, coreOf(s).data, Object.values(coreOf(s).cards)]).toEqual([900, 32, [4]]);
    await Promise.resolve();
    expect(h.events.map(([n, m]) => [n, m.pick ?? m.src])).toEqual([
      ['box_open', 'all'],
      ['wallet', 'box.ad'],
    ]);
  });

  it('takes nothing that is not there', async () => {
    const s = await open();
    expect([take(s, 3), waiting(s)]).toEqual([null, 1]);
  });
});

describe('the ledger', () => {
  it('is emptied into the bay at a settlement and when the page asks, each crate once', async () => {
    const s = await race(await race(parseSave(null)));
    give(s, { boxes: { iron: 2 } }, 'rally');
    expect([waiting(s), rules.dot?.(s, 1)]).toEqual([3, 3]); // counted where they lie
    await race(s);
    expect([have(s), coreOf(s).boxes]).toEqual(['1 2 0', {}]);
    give(s, { boxes: { safe: 1 } }, 'tower');
    expect([collect(s), collect(s), have(s)]).toEqual([true, false, '1 2 1']);
  });
});

describe('a save that came in broken', () => {
  const read = (box: unknown): ReturnType<typeof bayOf> =>
    bayOf(parseSave(JSON.stringify({ v: 7, titles: 2, lab: { box } })));

  it('is mended field by field', () => {
    const b = read({
      seed: 'x',
      no: -1,
      have: { paper: 2, iron: 'z', safe: -1 },
      toward: 9,
      dry: null,
      arm: 'gun',
      out: 4,
    });
    expect(b.seed).toBeLessThan(1e9);
    expect(b).toMatchObject({ no: 0, have: { paper: 2, iron: 0, safe: 0 }, toward: 0, dry: 0, titles: 2, since: -1 });
    expect([b.arm, b.out]).toEqual([null, null]);
    expect(read({ seed: 5, no: 3, have: 7, toward: 1.5, arm: 'cone' })).toMatchObject({
      seed: 5,
      no: 3,
      toward: 1.5,
      arm: 'cone',
    });
  });

  it('draws a crate again when what lay on the bench cannot be read', () => {
    const cash = { is: 'cash', cash: 5, data: 0 };
    const good = {
      kind: 'paper',
      things: [cash, { is: 'cards', cash: 0, data: 0, id: 'w3', n: 4 }, { ...cash, is: 'mix' }],
    };
    const have = { paper: 1 };
    expect(read({ have, out: good }).out).toEqual(good);
    const bad = [
      { ...good, kind: 'gold' },
      { ...good, things: [cash, cash] },
      { ...good, things: [cash, cash, null] },
      { ...good, things: [cash, cash, { is: 'cards', cash: 0, data: 0, id: 'x9', n: 4 }] },
      { ...good, things: [cash, cash, { is: 'gear', cash: 0, data: 0 }] },
      { ...good, things: [cash, cash, { is: 'cash', cash: -5, data: 0 }] },
      { ...good, kind: 'iron' }, // none of those waiting
    ];
    for (const out of bad) expect(read({ have, out }).out, JSON.stringify(out)).toBeNull();
  });
});

describe('a crate on the bench with more in it than crates hold (§3.3.206)', () => {
  const bench9 = (things: object[], kind: string, more: object = {}): Save =>
    parseSave(JSON.stringify({ v: 7, ...more, lab: { box: { have: { [kind]: 1 }, out: { kind, things } } } }));

  it('is read as the most one of its kind could', () => {
    const big = { cash: 1e9, data: 1e9 };
    const things = [
      { is: 'cards', ...big, id: 'r0', n: 1e9 },
      { is: 'cash', ...big },
      { is: 'data', ...big },
    ];
    for (const kind of ['paper', 'iron', 'safe'] as const)
      for (const reborn of [0, 6]) {
        const s = bench9(things, kind, { reborn });
        const size = CARDS[kind] / CARDS.paper;
        const got = bayOf(s).out?.things;
        expect(got?.map((t) => [t.cash, t.data, t.n])).toEqual([
          [0, 0, CARDS_WAS[kind] + 1], // more than now: src/lab/box/oldOut.test.ts
          [price(s, CASH * size), 0, undefined],
          [0, DATA * size, undefined],
        ]);
      }
    // three pieces of gear are a safe's; paper has none
    const g = pack(roll(0));
    const gear = [{ is: 'gear', cash: 0, data: 0, g, n: 3 }, ...things.slice(1)];
    expect(bayOf(bench9(gear, 'safe')).out?.things[0].n).toBe(3);
    expect(bayOf(bench9(gear, 'iron')).out?.things[0].n).toBe(1);
    expect(bayOf(bench9(gear, 'paper')).out).toBeNull();
  });

  it('and every crate there is comes back as it was', () => {
    for (const kind of ['paper', 'iron', 'safe'] as const)
      for (const cards of [true, false])
        for (const extra of [0, 1])
          for (let no = 0; no < 40; no++) {
            const s = parseSave(JSON.stringify({ v: 7, reborn: no % 7, races: 400 }));
            const b = bayOf(s);
            Object.assign(b, { seed: 7, no, have: { ...b.have, [kind]: 1 } });
            const things = draw(s, b, kind, { cards, extra, gear: no % 2 > 0 });
            b.out = { kind, things };
            expect(bayOf(again(s)).out).toEqual({ kind, things });
          }
  });
});
