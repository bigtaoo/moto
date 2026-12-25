// G13: the crew. An old career finds Mate in it; a rival signs once three scores are settled with him; whoever
// is in support changes the block the race is given, and stops when he is taken off it.
import { beforeEach, describe, expect, it, vi } from 'vitest';
import type { Save } from '../../meta';
import { parseSave } from '../../meta';
import { hired, riderLabel } from '../../names';
import { promote } from '../../rebirth';
import { type Build, PLAIN } from '../../sim/build';
import { GANG, ROSTER, WING } from '../../sim/config';
import { World } from '../../sim/world';
import { toBuild, total } from '../core/build';
import type { Finish } from '../core/dept';
import { lab } from '../core/run';
import { totalTo } from '../archive/road';
import { coreOf } from '../core/state';
import { starsOf } from '../mods/stars';

const h = vi.hoisted(() => ({ events: [] as [string, object][] }));
vi.mock('../../funnel', () => ({ event: (name: string, more: object) => h.events.push([name, more]) }));

const { loadWords } = await import('../../i18n/lab');
const { crewOf, mateIn, memberOf, postOf, waits } = await import('./record');
const { twinName, wingOf } = await import('./wing');
const { assign, basket, nameOf, raisable, raise, rules, sign, signable, signCost, starCost, supportOf, wingPower } =
  await import('./rules');
const { CREW, CUP_CARDS, MATE_AT, RIVALS, SETTLED, SIGN_CASH, STYLE, SUPPORT, WELCOME } = await import('./table');
type Note = import('./rules').Note;

interface Has {
  crew?: unknown;
  stars?: object;
  cards?: object;
  cash?: number;
  [k: string]: unknown;
}
const make = ({ crew, stars = {}, cards = {}, cash = 1e6, ...more }: Has = {}): Save =>
  parseSave(
    JSON.stringify({
      v: 7,
      races: 30,
      cash,
      ...more,
      lab: { core: { played: 0, cards }, mods: { stars }, ...(crew === undefined ? {} : { crew }) },
    }),
  );
const full = (id: number) => Object.assign([0, 0, 0, 0, 0, 0, 0, 0], { [id]: SETTLED });
const block = (s: Save): Build => toBuild(total([rules.add?.(s, 0) ?? {}]), 0, 1000);

interface Rode {
  kos?: Record<number, number>;
  ally?: boolean;
  thug?: boolean;
  kind?: string;
}
/** A race as the lab hands it over, the save's cup and feuds already moved on. */
const race = ({ kos = {}, ally = false, thug = false, kind = 'cup' }: Rode = {}): Finish => {
  const riders = [
    { id: 0, isPlayer: true, koByPlayer: 0 },
    ...RIVALS.map((id) => ({ id, koByPlayer: kos[id] ?? 0 })),
    ...(ally ? [{ id: 8, ally: true, koByPlayer: 0 }] : []),
    ...(thug ? [{ id: 9, thug: true, koByPlayer: 9 }] : []),
  ];
  return { kind, share: 1, w: { riders }, place: 1, falls: 0, paid: 0, extra: 0, data: 0, now: 0 } as unknown as Finish;
};
const settle = (s: Save, f: Finish): Note => rules.settle?.(s, f) as Note;
/** Four races, the cup's own count moved on as the career does it. */
const cup = (s: Save, races: Rode[]): Note => {
  let last = {} as Note;
  races.forEach((r, i) => {
    s.cup.race = (i + 1) % races.length;
    last = settle(s, race(r));
  });
  return last;
};

beforeEach(() => {
  h.events.length = 0;
});

describe('Mate', () => {
  it('is there for a career that hired one before there was a crew', () => {
    // the hire waiting for its race, and the one already used up: a v6 save has nothing of the lab in it
    for (const pit of [{ mate: true }, {}]) {
      const s = parseSave(JSON.stringify({ v: 6, races: 40, cash: 5000, pit }));
      lab.enter(s, 0);
      expect(mateIn(s), JSON.stringify(pit)).toBe(true);
      expect(memberOf(s, 0)).toBe(true);
      rules.first?.(s, 40);
      expect(crewOf(s).mate).toBe(true);
      expect(coreOf(s).cards.m0).toBe(WELCOME);
      expect(wingOf(s)).toBe(0);
    }
  });

  it('comes to a new career with the first hire, or with the dummy grown up', () => {
    const s = make();
    s.cup.race = 1;
    expect(mateIn(s)).toBe(false);
    expect(settle(s, race()).joined).toBe(false);
    expect(settle(s, race({ ally: true })).joined).toBe(true);
    expect(settle(s, race({ ally: true })).joined).toBe(false);
    expect(coreOf(s).cards.m0).toBe(WELCOME);
    expect(mateIn(make({ pit: { hired: true } }))).toBe(true);
    const grown = (lv: number) => {
      const g = make();
      g.lab.archive = { xp: totalTo(lv) };
      return mateIn(g);
    };
    expect([grown(MATE_AT - 1), grown(MATE_AT)]).toEqual([false, true]);
  });
});

describe('the record', () => {
  it.each([
    ['a string', 'x'],
    ['nothing', null],
    ['the wrong things in it', { signed: 'no', wing: 9, sup: 4, feuds: {}, seen: 3, cup: [] }],
    ['nobody he has', { signed: [0, 9, -1, 2.5, '3', null], wing: 3, sup: [3, 3], feuds: [9, -2, 'a', null] }],
  ])('reads %s as an empty crew', (_, crew) => {
    const c = crewOf(make({ crew }));
    expect(c.signed).toEqual([]);
    expect([c.wing, ...c.sup, ...c.feuds]).toEqual(Array(11).fill(0));
    expect(() => settle(make({ crew }), race())).not.toThrow();
    expect(rules.add?.(make({ crew }), 0)).toEqual({ wingAttack: 0, wingDefence: 0 });
  });

  it('has nobody in two places', () => {
    const c = crewOf(make({ crew: { signed: [1, 2, 2], wing: 1, sup: [1, 2] } }));
    expect([c.signed, c.wing, c.sup]).toEqual([[1, 2], 1, [0, 2]]);
    expect(crewOf(make({ crew: { signed: [1, 2], wing: 0, sup: [2, 2] } })).sup).toEqual([2, 0]);
  });

  it('sends the race his number when somebody signed rides beside the player, and nothing for Mate', () => {
    const crew = { signed: [4, 7], mate: true, wing: 7, sup: [0, 0] };
    expect(rules.add?.(make({ crew }), 0)).toMatchObject({ mate: 7 });
    expect(rules.add?.(make({ crew: { ...crew, wing: 0 } }), 0)).not.toHaveProperty('mate');
  });

  it('outlives a promotion: the members, their stars and the scores', () => {
    const s = make({
      crew: { signed: [1, 7], mate: true, wing: 7, sup: [1, 0], feuds: [0, 3, 2, 0, 0, 0, 0, 4] },
      stars: { m1: 4 },
      div: 4,
      tier: 2,
      endless: 9,
      races: 200,
    });
    const was = crewOf(s);
    expect(promote(s)).not.toBeNull();
    expect(crewOf(s)).toMatchObject({ signed: was.signed, wing: 7, sup: [1, 0], feuds: was.feuds });
    expect(starsOf(s, 'm1')).toBe(4);
    // the career's own count starts again at nought, and so do the scores after it
    s.feud.nemesis = { id: 6, hurt: 0, paid: 0 };
    settle(s, race());
    s.feud.broken = 1;
    s.feud.nemesis = null;
    expect(settle(s, race()).settled).toEqual({ id: 6, n: 1 });
  });
});

describe('a contract', () => {
  it('is on the table after the third score settled with the same one', () => {
    const s = make({ crew: { seen: { n: 0, id: 0 } } });
    const feud = (broken: number, id: number) => {
      s.feud.broken = broken;
      s.feud.nemesis = id ? { id, hurt: 0, paid: 0 } : null;
      return settle(s, race()).settled;
    };
    expect(feud(0, 5)).toBeNull();
    expect(feud(1, 5)).toEqual({ id: 5, n: 1 });
    expect(feud(1, 5)).toBeNull();
    expect(feud(2, 3)).toEqual({ id: 5, n: 2 });
    expect(feud(3, 5)).toEqual({ id: 3, n: 1 });
    expect(waits(s, 5)).toBe(false);
    expect(feud(4, 0)).toEqual({ id: 5, n: 3 });
    expect(waits(s, 5)).toBe(true);
    expect(h.events).toContainEqual(['crew_contract', { id: 5 }]);
    expect(rules.dot?.(s, 0)).toBe(1);
  });

  it('counts the scores an old career had settled for the ones met the most', () => {
    const s = make({ feud: { beef: [], nemesis: { id: 4, hurt: 0, paid: 0 }, broken: 4 } });
    s.prof.ahead[6] = 20;
    s.prof.behind[2] = 9;
    rules.first?.(s, 90);
    expect(crewOf(s).feuds).toEqual([0, 0, 1, 0, 0, 0, 3, 0]);
    expect(crewOf(s).seen).toEqual({ n: 4, id: 4 });
    expect(waits(s, 6)).toBe(true);
  });

  it('costs more for each one signed and for each career rebuilt, and never less', () => {
    const costs = RIVALS.map((_, n) => signCost(make({ crew: { signed: RIVALS.slice(0, n) } })));
    expect(costs).toEqual(SIGN_CASH);
    for (let i = 1; i < costs.length; i++) expect(costs[i]).toBeGreaterThan(costs[i - 1]);
    expect(signCost(make({ reborn: 2 }))).toBeGreaterThan(costs[0]);
  });

  it('signed: paid, his first cards, and a free spot in support', () => {
    const s = make({ cash: 20_000, crew: { feuds: full(1) } });
    expect(signable(s, 1)).toBe(true);
    expect(sign(s, 1)).toBe(true);
    expect(s.cash).toBe(20_000 - SIGN_CASH[0]);
    expect(coreOf(s).cards.m1).toBe(WELCOME);
    expect([memberOf(s, 1), postOf(s, 1), waits(s, 1)]).toEqual([true, 'sup0', false]);
    expect(h.events).toContainEqual(['crew_signed', { id: 1, n: 1, cash: SIGN_CASH[0] }]);
    // what he brought is what his second star asks for
    expect(raisable(s, 1)).toBe(true);
    // twice is not a thing
    expect(sign(s, 1)).toBe(false);
  });

  it('is not signed without the money, nor before it is there', () => {
    const poor = make({ cash: SIGN_CASH[0] - 1, crew: { feuds: full(1) } });
    expect(sign(poor, 1)).toBe(false);
    expect(poor.cash).toBe(SIGN_CASH[0] - 1);
    expect(sign(make(), 1)).toBe(false);
    expect(sign(make(), 0)).toBe(false);
  });

  it('with the support full he waits on the bench', () => {
    const s = make({ crew: { signed: [2, 3], sup: [2, 3], feuds: full(1) } });
    expect(sign(s, 1)).toBe(true);
    expect(postOf(s, 1)).toBeNull();
    expect(crewOf(s).sup).toEqual([2, 3]);
  });
});

describe('the posts', () => {
  it('moves one about, and leaves nobody in two of them', () => {
    const s = make({ crew: { signed: [1, 2, 3], mate: true, sup: [1, 2] } });
    expect(assign(s, 1, 'wing')).toBe(true);
    expect([crewOf(s).wing, crewOf(s).sup]).toEqual([1, [0, 2]]);
    assign(s, 3, 'sup0');
    expect(crewOf(s).sup).toEqual([3, 2]);
    assign(s, 1, 'sup1');
    expect([crewOf(s).wing, crewOf(s).sup]).toEqual([0, [3, 1]]);
    assign(s, 3, null);
    expect(postOf(s, 3)).toBeNull();
    assign(s, 3, 'wing');
    expect(assign(s, 0, 'wing')).toBe(true);
    expect(wingOf(s)).toBe(0);
  });

  it('has none for a stranger, nor a chair in support for Mate', () => {
    const s = make({ crew: { mate: true } });
    expect(assign(s, 1, 'wing')).toBe(false);
    expect(assign(s, 0, 'sup0')).toBe(false);
    expect(assign(make(), 0, 'wing')).toBe(false);
  });

  it('keeps Mate on the wing: no chair takes him, he is not sent off it, and what is refused changes nothing (X04)', () => {
    for (const crew of [
      { signed: [1, 2], mate: true, wing: 0, sup: [1, 0] },
      { signed: [1, 2], mate: true, wing: 2, sup: [1, 0] },
    ])
      for (const post of ['sup0', 'sup1', null] as const) {
        const s = make({ crew });
        const was = JSON.stringify(s);
        expect(assign(s, 0, post), String(post)).toBe(false);
        expect(JSON.stringify(s)).toBe(was);
        expect(postOf(s, 1)).toBe('sup0');
      }
  });
});

describe('support', () => {
  const working = (id: number, n: number, more: Has = {}) =>
    make({ crew: { signed: [id], sup: [0, id] }, stars: { [`m${id}`]: n }, ...more });
  const idle = (id: number, n: number) => make({ crew: { signed: [id] }, stars: { [`m${id}`]: n } });

  it.each(RIVALS.map((id) => [ROSTER[id - 1].name, id] as const))('%s counts, more for every star', (_, id) => {
    const at = (s: Save) => total([rules.add?.(s, 0) ?? {}]);
    let was = at(idle(id, 1));
    expect(at(idle(id, 6))).toEqual(was);
    const [key] = Object.keys(SUPPORT[id]) as ['attack'];
    for (let n = 1; n <= 6; n++) {
      const is = at(working(id, n));
      expect(is[key], `${n} stars`).toBeGreaterThan(was[key]);
      was = is;
    }
  });

  it.each([1, 3, 4, 6, 7])('and is in the block of the race (rider %i)', (id) => {
    const [none, one, six] = [idle(id, 1), working(id, 1), working(id, 6)].map(block);
    expect(one).not.toEqual(none);
    expect(six).not.toEqual(one);
  });

  it('two of them add up', () => {
    const b = block(make({ crew: { signed: [1, 3], sup: [1, 3] } }));
    expect(b.dealt).toBeGreaterThan(1000);
    expect(b.taken).toBeLessThan(PLAIN.taken);
  });

  it("Sticker's pan is there on the grid, unless the ride's fifth star has the place", () => {
    const pan = (s: Save) => new World({ seed: 3, div: 0, vehicle: s.garage.cur, build: block(s) }).player.spare;
    const ride = (cur: number, more: object = {}) => ({ garage: { owned: [0, 1, 2, 3, 4, 5], cur }, ...more });
    for (let cur = 0; cur < 6; cur++) {
      expect(pan(working(4, 1, ride(cur))), `ride ${cur}`).toBe('pan');
      expect(pan(make({ crew: { signed: [4] }, ...ride(cur) })), `ride ${cur}`).toBeNull();
    }
    const taken = CREW.slice(0, 6).filter(
      (cur) => basket(make({ ...ride(cur), stars: { [`r${cur}`]: 5 } })) === 'taken',
    );
    expect(taken.length).toBeGreaterThan(0);
    const s = make({ ...ride(taken[0]), stars: { [`r${taken[0]}`]: 5 } });
    expect(supportOf(s, 4, 2)).toEqual({ push: 20 });
    expect(supportOf(s, 0, 2)).toEqual({});
  });
});

describe('the wingman', () => {
  it('hits harder and lasts longer with every star, each in his own way', () => {
    const wing = (id: number, n: number) =>
      block(make({ crew: { signed: RIVALS, mate: true, wing: id }, stars: { [`m${id}`]: n } })).wing;
    for (const id of CREW) {
      const [one, six] = [wing(id, 1), wing(id, 6)];
      expect(six.dealt, `${id}`).toBeGreaterThan(one.dealt);
      expect(six.taken, `${id}`).toBeLessThan(one.taken);
    }
    expect(wing(0, 1)).toEqual(PLAIN.wing);
    expect(new Set(STYLE.map(String)).size).toBeGreaterThan(5);
    expect(wingPower(0, 6)[0]).toBeCloseTo(1.2);
  });

  it('goes by a name that is not the one of the rival on the same road', () => {
    for (const id of RIVALS) {
      const s = make({ crew: { signed: [id], wing: id } });
      hired.name = twinName(wingOf(s));
      expect(riderLabel(WING.name)).toBe(`${ROSTER[id - 1].name} #2`);
      expect([...ROSTER.map((r) => riderLabel(r.name)), riderLabel(GANG.name)]).not.toContain(riderLabel(WING.name));
    }
    hired.name = twinName(0);
    expect(riderLabel(WING.name)).toBe('Mate');
    expect(nameOf(0)).toBe('Mate');
  });
});

describe('the stars', () => {
  it('are paid in his cards and cash, and kept with the others', () => {
    const s = make({ crew: { signed: [1], mate: true }, cards: { m1: 4 }, cash: 400 });
    expect(starCost(s, 1, 2)).toEqual({ cash: 400, cards: { m1: 4 } });
    expect(raise(s, 1)).toBe(true);
    expect([s.cash, starsOf(s, 'm1')]).toEqual([0, 2]);
    expect(h.events).toContainEqual(['star_up', { id: 'm1', to: 2, cash: 400, cards: 4 }]);
    expect(raise(s, 1)).toBe(false);
    // a stranger's cards buy nothing, and there is no seventh
    expect(raisable(make({ cards: { m2: 99 } }), 2)).toBe(false);
    expect(raisable(make({ cards: { m2: 999 }, crew: { signed: [2] }, stars: { m2: 6 } }), 2)).toBe(false);
  });

  it('cost more in a rebuilt career', () => {
    expect(starCost(make({ reborn: 3 }), 1, 4).cash).toBeGreaterThan(starCost(make(), 1, 4).cash as number);
  });
});

describe("the cup's cards", () => {
  const signed = () => make({ crew: { signed: [1, 2, 3], mate: true, wing: 0, sup: [1, 2] } });

  it('go to the signed ones knocked off the most, one each and two at most', () => {
    const s = signed();
    const n = cup(s, [{ kos: { 1: 1, 7: 5 } }, { kos: { 3: 2 } }, { kos: { 2: 4 } }, { kos: { 3: 1 }, thug: true }]);
    expect(n.cards).toEqual([
      [2, 1],
      [3, 1],
    ]);
    expect(n.cards).toHaveLength(CUP_CARDS);
    expect(coreOf(s).cards).toMatchObject({ m2: 1, m3: 1 });
    expect(coreOf(s).cards.m7).toBeUndefined();
    // the next cup starts from nought
    expect(cup(s, [{}, {}, {}, {}]).cards).toEqual([]);
  });

  it('and one to the wingman who rode in it', () => {
    const s = signed();
    expect(cup(s, [{}, { ally: true }, {}, {}]).cards).toEqual([[0, 1]]);
    assign(s, 1, 'wing');
    expect(cup(s, [{ ally: true, kos: { 1: 1 } }, {}, {}, {}]).cards).toEqual([[1, 2]]);
  });

  it('are not paid by any other race', () => {
    const s = signed();
    for (const kind of ['free', 'daily', 'mp', 'launch'])
      expect(settle(s, race({ kind, kos: { 1: 3 }, ally: true })).cards).toEqual([]);
    expect(crewOf(s).cup).toEqual({ ko: Array(8).fill(0), rode: false });
  });

  it('forget a cup that was dropped half way', () => {
    const s = signed();
    s.cup.race = 2;
    settle(s, race({ kos: { 1: 3 } }));
    expect(cup(s, [{}, {}, {}, {}]).cards).toEqual([]);
  });
});

describe('the next step', () => {
  it('is a signature for a free spot, and the stars of who is in support', async () => {
    await loadWords('crew', 'en');
    const s = make({ crew: { signed: [1, 2], sup: [1, 0], feuds: full(3) }, stars: { m1: 2 } });
    const steps = rules.next?.(s, 0) ?? [];
    expect(steps.map((x) => x.key)).toEqual(['m1.3', 'm3.sign']);
    expect(steps[0].cost).toEqual(starCost(s, 1, 3));
    expect(steps[0].add).toEqual({ attack: 17 });
    for (const x of steps) expect(x.name()).toMatch(/Bumper|Dent/);
  });

  it('is not a thing that makes nobody stronger', () => {
    // Wobbles brings data, Nugget money
    expect(rules.next?.(make({ crew: { signed: [2], sup: [2, 0], feuds: full(5) } }), 0)).toEqual([]);
    expect(rules.next?.(make(), 0)).toEqual([]);
  });
});
