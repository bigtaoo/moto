// G14: the trophy room. The medals are checked against the game's own cup (src/career.ts settles it, the room only
// hears of the race), an old career's back pay against what its save says it did.
import { beforeEach, describe, expect, it, vi } from 'vitest';
import { settleRace } from '../../career';
import { cupRaces } from '../../cup';
import { parseSave, type Save } from '../../meta';
import { Prng } from '../../sim/rng';
import { ROSTER, type WeaponKind } from '../../sim/config';
import { DIVISIONS, VEHICLES } from '../../sim/ladder';
import type { Finish, RaceKind } from '../core/dept';
import { TRACKS } from '../../ach2';
import { colOf } from '../../col';

const sent = vi.hoisted(() => [] as [string, Record<string, unknown>][]);
vi.mock('../../funnel', () => ({
  event: (name: string, data: Record<string, unknown>) => {
    sent.push([name, data]);
  },
}));

const { catchUp, claim, rules } = await import('./rules');
const { mastered, medalled, points, read, standing, tiered } = await import('./room');
const { hang } = await import('./medals');
const T = await import('./table');
type Note = import('./rules').Note;

const save = (more: object = {}): Save => parseSave(JSON.stringify({ v: 7, lab: { core: { played: 0 } }, ...more }));
const open = (s: Save, races = 0): Save => {
  s.lab.trophy = {};
  rules.first?.(s, races);
  return s;
};

interface Race {
  kind?: RaceKind;
  div?: number;
  places?: number[];
  falls?: number;
  kos?: number;
  ride?: number;
  weapon?: WeaponKind | null;
  /** What each weapon put down; all of `kos` with `weapon` unless told. */
  kosBy?: Partial<Record<WeaponKind, number>>;
}
/** A race at the flag, as much of it as the room reads. Rider 0 is the player; the rest take the places left. */
function finish(r: Race): Finish {
  const places = r.places ?? [8, 1, 2, 3, 4, 5, 6, 7];
  const riders = [...places.map((place) => ({ place, thug: false })), { place: 1, thug: true }];
  const w = {
    divIndex: r.div ?? 0,
    riders,
    player: { place: places[0], weapon: r.weapon ?? null },
    vehicle: r.ride ?? 0,
    kos: r.kos ?? 0,
    kosBy: r.kosBy ?? (r.weapon ? { [r.weapon]: r.kos ?? 0 } : {}),
  } as unknown as Finish['w'];
  const base = { kind: r.kind ?? 'cup', share: 1, w, place: places[0], falls: r.falls ?? 5 } as const;
  return { ...base, paid: 0, extra: 0, data: 0, now: 0 };
}
const run = (s: Save, r: Race = {}): Note => {
  s.played++;
  return rules.settle?.(s, finish(r)) as Note;
};
/** The player in `place`, the rest in the order of `rng`. */
function field(place: number, rng: Prng): number[] {
  const left = Array.from({ length: ROSTER.length + 1 }, (_, i) => i + 1).filter((p) => p !== place);
  const out = [place];
  while (left.length) out.push(...left.splice(Math.floor(rng.float() * left.length), 1));
  return out;
}
/** A cup race through the game's own settlement, then the room's. */
function cupRace(s: Save, places: number[], falls = 5) {
  const div = s.div;
  s.played++;
  const zero = places.map(() => 0);
  const end = settleRace(s, {
    place: places[0],
    kos: 0,
    grudgeKos: 0,
    shoves: 0,
    nearPay: 0,
    chainPay: 0,
    stuntPay: 0,
    mutator: false,
    fines: 0,
    grudges: [],
    places,
    koPlayer: zero,
    koByPlayer: zero,
  }).end;
  return { end, div, note: rules.settle?.(s, finish({ div, places, falls })) as Note };
}

beforeEach(() => {
  sent.length = 0;
});

describe('the score', () => {
  it('is read off the save and writes nothing', () => {
    const s = open(save({ prof: { rode: [40, 3, 0, 9, 0, 1] }, life: { kos: 900, wins: 21 }, races: 60, titles: 1 }));
    const was = JSON.stringify(s);
    const lv = standing(s);
    for (let i = 0; i < 3; i++) expect(standing(s)).toEqual(lv);
    rules.add?.(s, 0);
    rules.dot?.(s, 0);
    expect(JSON.stringify(s)).toBe(was);
    expect(lv.lv).toBe(3);
  });

  it('counts a level of mastery as one, a medal as two, a tier as one', () => {
    const r = read(save());
    expect(points(r)).toBe(0);
    r.rides[0] = 8; // two levels
    r.weapons.pan = 500; // ten
    hang(r, { cls: 0, div: 1, n: 3 });
    r.feats.kos = 4;
    expect([mastered(r), medalled(r), tiered(r), points(r)]).toEqual([12, 3, 4, 22]);
  });

  it('levels cost more as they go, and stop at fifty', () => {
    expect(T.levelOf(0)).toEqual({ lv: 0, have: 0, cost: 5 });
    expect(T.levelOf(4).lv).toBe(0);
    expect(T.levelOf(5)).toEqual({ lv: 1, have: 0, cost: 5 });
    let all = 0;
    for (let n = 1; n <= T.LEVELS; n++) {
      expect(T.costOf(n)).toBeGreaterThanOrEqual(T.costOf(n - 1));
      all += T.costOf(n);
      expect(T.levelOf(all).lv).toBe(n);
      expect(T.levelOf(all - 1).lv).toBe(n - 1);
    }
    expect(T.levelOf(all + 500)).toEqual({ lv: 50, have: 0, cost: 0 });
    // six rides and seven weapons do not quite reach the last level: the fleet and the new weapons (G13, G18) do
    const most =
      10 * (T.RIDES + T.WEAPONS.length) +
      T.POINTS.medal * T.CLASSES * T.ROADS * T.MEDALS +
      T.FEATS.reduce((n, f) => n + f.steps.length, 0);
    expect(T.levelOf(most).lv).toBeGreaterThan(45);
    expect(most + 10 * 5).toBeGreaterThan(all);
  });

  it('adds a point of cash on odd levels and of data on even ones, 25% of each at the top', () => {
    expect([0, 1, 2, 3, 50].map(T.bonusAt)).toEqual([
      { cash: 0, data: 0 },
      { cash: 10, data: 0 },
      { cash: 10, data: 10 },
      { cash: 20, data: 10 },
      { cash: 250, data: 250 },
    ]);
    const s = open(save({ races: 60, life: { kos: 900, wins: 21 } }));
    expect(rules.add?.(s, 0)).toEqual(T.bonusAt(standing(s).lv));
  });
});

describe('the lists', () => {
  it('are the game’s own, so a new ride, weapon or road needs nothing here', () => {
    const r = read(save());
    expect(r.rides).toHaveLength(VEHICLES.length);
    expect(T.ROADS).toBe(DIVISIONS.length);
    expect(Object.keys(r.weapons)).toEqual(T.WEAPONS);
  });

  it('feats go up, and keep every step of the achievements they grew from', () => {
    for (const f of T.FEATS) {
      const steps = f.steps.map((_, i) => f.steps[i] || Number.POSITIVE_INFINITY);
      expect([...steps].sort((a, b) => a - b)).toEqual(steps);
      expect(new Set(steps).size).toBe(steps.length);
    }
    for (const t of TRACKS) {
      const f = T.FEATS.find((x) => x.id === t.id);
      for (const n of t.steps) expect(f?.steps).toContain(n);
    }
  });
});

describe('a race', () => {
  it('counts one on its ride and gives its knockdowns to the weapon they were made with', () => {
    const s = open(save());
    const cash = s.cash;
    for (let i = 0; i < 3; i++) run(s, { ride: 2, kos: 4, weapon: 'bat' });
    const r = read(s);
    expect(r.rides[2]).toBe(3);
    expect(r.weapons.bat).toBe(12);
    // ride level 1, bat levels 1 and 2
    expect(s.cash - cash).toBe(3 * T.MASTER_CASH);
    expect(run(s, { ride: 2, kos: 30 })).toMatchObject({ master: [], cash: 0 });
    expect(read(s).weapons.bat).toBe(12);
  });

  it('shares its knockdowns out among the weapons that made them, whatever is in hand at the line (G18b)', () => {
    const s = open(save());
    const n = run(s, { kos: 9, weapon: 'mop', kosBy: { bat: 5, pan: 2 } });
    const r = read(s);
    expect([r.weapons.bat, r.weapons.pan, r.weapons.mop]).toEqual([5, 2, 0]);
    expect(n.master).toEqual([{ weapon: 'bat', lv: 1 }]);
  });

  it('says every level it brought, and pays by the class', () => {
    const s = open(save());
    s.reborn = 2;
    const cash = s.cash;
    const n = run(s, { kos: 30, weapon: 'pan' });
    expect(n.master).toEqual([{ weapon: 'pan', lv: 3 }]);
    expect(n.cash).toBe(s.cash - cash);
    expect(n.cash).toBeGreaterThan(3 * T.MASTER_CASH);
  });

  it('without a world (the launch, online) changes no mastery', () => {
    const s = open(save());
    s.played++;
    const n = rules.settle?.(s, { ...finish({}), kind: 'online', w: null }) as Note;
    expect(n).toMatchObject({ master: [], medal: null });
    expect(read(s).rides).toEqual(VEHICLES.map(() => 0));
  });

  it('raises a feat by the save’s own count and keeps it when the count falls', () => {
    const s = open(save());
    s.feud.broken = 6;
    expect(run(s).feats).toEqual([{ id: 'broken', n: 5 }]);
    s.feud.broken = 0;
    expect(run(s).feats).toEqual([]);
    expect(read(s).feats.broken).toBe(2);
  });

  it('puts a trophy on the shelf at level ten, once', () => {
    const s = open(save());
    const r = s.lab.trophy as unknown as ReturnType<typeof read>;
    r.rides = [250, 250, 250, 250, 250, 2];
    r.weapons.pan = 45;
    // one point short: the third race on the last ride is the point
    expect(points(read(s))).toBe(54);
    expect(standing(s).lv).toBe(9);
    const n = run(s, { ride: 5 });
    expect(n).toMatchObject({ was: 9, trophy: 0, now: { lv: 10 } });
    expect(run(s, { ride: 5 }).trophy).toBe(-1);
    expect(sent.filter(([e]) => e === 'trophy_lv')).toHaveLength(1);
  });
});

describe('medals', () => {
  it('agree with the game’s own cup over a hundred cups', () => {
    const rng = new Prng(5);
    const s = open(save());
    const seen = new Set<number>();
    for (let cups = 0; cups < 100; cups++) {
      (s.lab.trophy as Record<string, unknown>).medals = {};
      let last: ReturnType<typeof cupRace>;
      const falls = Math.floor(rng.float() * 5);
      do {
        // a player who is mostly near the front
        last = cupRace(s, field(1 + Math.floor(rng.float() * rng.float() * 8), rng), falls);
        if (!last.end) expect(last.note.medal).toBeNull();
      } while (!last.end);
      const { end, div, note } = last;
      const won = end.rank === 1 || end.champion;
      const want = end.rank > 3 ? undefined : won ? (falls <= T.CLEAN ? 3 : 2) : 1;
      expect(note.medal?.n).toBe(want);
      if (want) expect(note.medal).toEqual({ cls: 0, div, n: want });
      seen.add(want ?? 0);
    }
    expect([...seen].sort()).toEqual([0, 1, 2, 3]);
  });

  it('hang the better one and never take one down', () => {
    const r = read(save());
    expect(hang(r, { cls: 0, div: 0, n: 2 })).not.toBeNull();
    expect(hang(r, { cls: 0, div: 0, n: 1 })).toBeNull();
    expect(hang(r, { cls: 0, div: 0, n: 3 })).not.toBeNull();
    expect(r.medals).toEqual({ '0,0': 3 });
  });

  it('give the first one for a road gone past in a way the room did not see', () => {
    const s = open(save());
    s.div = 1;
    s.reach = 1;
    expect(run(s, { div: 0 }).medal).toEqual({ cls: 0, div: 0, n: 1 });
  });

  it('come only from the cup', () => {
    const s = open(save());
    s.div = 1;
    expect(run(s, { div: 0, kind: 'free' }).medal).toBeNull();
  });

  it('go to the class the cup was run in', () => {
    const s = open(save({ reborn: 2 }));
    const rng = new Prng(9);
    let n: Note['medal'] = null;
    for (let i = 0; i < cupRaces(s.cup); i++) n = cupRace(s, field(1, rng), 0).note.medal ?? n;
    expect(n).toEqual({ cls: 2, div: 0, n: 3 });
  });
});

describe('an old career', () => {
  const OLD = {
    played: 300,
    races: 300,
    div: 2,
    reach: 3,
    tier: 0,
    reborn: 1,
    titles: 3,
    prof: { rode: [120, 60, 41, 20, 0, 3] },
    life: { kos: 2000, wins: 95 },
    col: { seen: { w: ['pan', 'bat', 'noodle', 'cone', 'junk'] }, n: { near: 500, shoves: 260 } },
  };

  it('gets back what its save says it did', () => {
    const s = open(save(OLD), 300);
    const r = read(s);
    expect(r.rides.slice(0, 6)).toEqual([120, 60, 41, 20, 0, 3]);
    expect([r.weapons.pan, r.weapons.bat, r.weapons.oil]).toEqual([150, 150, 0]);
    // the class below: every road, and the season's title; this one: the three roads behind it
    expect(r.medals).toEqual({ '0,0': 1, '0,1': 1, '0,2': 1, '0,3': 1, '0,4': 2, '1,0': 1, '1,1': 1, '1,2': 1 });
    expect(r.feats.kos).toBe(4);
    expect(standing(s).lv).toBeGreaterThan(8);
  });

  it('has the money waiting for one tap, and one only', () => {
    const s = open(save(OLD), 300);
    const cash = s.cash;
    const { owe } = read(s);
    expect(owe).toMatchObject({ master: mastered(read(s)), medals: 9 });
    expect(rules.dot?.(s, 0)).toBe(1);
    const paid = claim(s);
    expect(paid).toBeGreaterThan(0);
    expect(s.cash).toBe(cash + paid);
    expect(claim(s)).toBe(0);
    expect(s.cash).toBe(cash + paid);
    expect(rules.dot?.(s, 0)).toBe(0);
    expect(sent.filter(([e]) => e === 'trophy_back')).toHaveLength(1);
  });

  it('is paid half of what a career begun since gets', () => {
    const half = read(open(save(OLD), 300)).owe?.cash ?? 0;
    expect(read(open(save(OLD), 0)).owe?.cash).toBe(half * 2);
  });

  it('catches up with a race the profile counted late, and never counts one twice', () => {
    const s = open(save({ prof: { rode: [4] } }), 4);
    s.prof.rode[0] = 6; // the race before, in from its own chunk after the room had looked, and this one
    run(s);
    expect(read(s).rides[0]).toBe(6);
    s.prof.rode[0] = 6; // this one is still to come
    run(s);
    expect(read(s).rides[0]).toBe(7);
  });

  it('raises what was counted between races when the page is opened, once', () => {
    const s = open(save());
    s.titles = 1;
    sent.length = 0;
    expect(catchUp(s)).toBe(true);
    expect(read(s).feats.titles).toBe(1);
    expect(catchUp(s)).toBe(false);
  });

  it('is told of the back pay on the race that opened the room, and that race counts once', () => {
    const s = save(OLD);
    s.lab.trophy = {};
    rules.first?.(s, 300);
    const was = read(s);
    const n = rules.settle?.(s, finish({ ride: 0, kos: 9, weapon: 'pan' })) as Note;
    expect(n).toMatchObject({ back: true, master: [], cash: 0 });
    expect(read(s).weapons).toEqual(was.weapons);
    expect(run(s, { ride: 0 }).back).toBe(false);
    expect(read(s).rides[0]).toBe(121);
  });

  it('keeps its level through a rebuild', () => {
    const s = open(save(OLD), 300);
    const { lv } = standing(s);
    Object.assign(s, { reborn: 2, div: 0, reach: 0, tier: 0 });
    s.feud.broken = 0;
    run(s);
    expect(standing(s).lv).toBeGreaterThanOrEqual(lv);
  });

  it('with a finished season has all five roads, the last one won', () => {
    const r = read(open(save({ tier: 1 })));
    expect(Object.values(r.medals)).toEqual([1, 1, 1, 1, 2]);
    expect(read(open(save({ div: 4, reach: 4, gate: 1 }))).medals['0,4']).toBe(1);
    expect(read(open(save({ div: 4, reach: 4 }))).medals['0,4']).toBeUndefined();
  });

  it('a new one has nothing waiting', () => {
    const s = open(save());
    expect(read(s).owe).toBeNull();
    expect(rules.dot?.(s, 0)).toBe(0);
    expect(claim(s)).toBe(0);
  });
});

describe('a broken save', () => {
  it('loses the broken field and nothing else', () => {
    const s = save();
    s.lab.trophy = {
      rides: [30, -4, 'x', null, 1e99],
      weapons: { pan: 40, bat: 'lots' },
      medals: { '0,0': 9, '0,1': 2, '9,9': 3, nope: 1, '1,0': -1 },
      feats: { kos: 400, races: Number.NaN },
      last: { cls: 0, div: 0, of: 4, pts: [1, 2] },
      titles: 'three',
      since: {},
      owe: [],
      later: 'a newer build’s own',
    };
    const r = read(s);
    expect(r.rides.filter(Boolean)).toEqual([30]);
    expect([r.weapons.pan, r.weapons.bat]).toEqual([40, 0]);
    expect(r.medals).toEqual({ '0,0': 3, '0,1': 2 });
    expect([r.feats.kos, r.feats.races]).toEqual([T.FEATS.find((f) => f.id === 'kos')?.steps.length, 0]);
    expect([r.last, r.owe]).toEqual([null, null]);
    run(s);
    expect((s.lab.trophy as Record<string, unknown>).later).toBe('a newer build’s own');
    const pts = ROSTER.map(() => 1);
    for (const last of [{ pts }, { cls: 0, div: 0, of: 4, pts: [...pts, 'x'] }, 7]) {
      (s.lab.trophy as Record<string, unknown>).last = last;
      expect(read(s).last).toBeNull();
    }
    for (const lab of [[], 'x', 3, null]) {
      s.lab.trophy = lab as never;
      expect(points(read(s))).toBe(0);
    }
  });

  it('does not touch the weekly tasks of the save when it counts the feats', () => {
    const s = save({ col: { n: { near: 30 } } });
    const col = JSON.stringify(s.col);
    open(s);
    expect(JSON.stringify(s.col)).toBe(col);
    expect(colOf(s).n.near).toBe(30);
  });
});

describe('a room that came in broken (§3.3.206)', () => {
  const room = (trophy: object): Save => save({ lab: { core: { played: 0 }, trophy } });

  it('owes no more than all there is to have reached', () => {
    const all = (T.RIDES + T.WEAPONS.length) * T.RIDE_AT.length;
    const owe = { master: 1e9, medals: 1e9, feats: 1e9, cash: 1e9 };
    expect(read(room({ owe })).owe).toEqual({
      master: all,
      medals: T.CLASSES * T.ROADS * T.MEDALS,
      feats: T.FEATS.reduce((n, f) => n + f.steps.length, 0),
      cash: all * T.MASTER_CASH,
    });
    // the cash goes by the levels it is for
    const s = room({ owe: { ...owe, master: 3 } });
    expect(claim(s)).toBe(3 * T.MASTER_CASH);
    expect(read(room({ owe: { cash: 500 } })).owe).toBeNull();
    // what is right stays
    const good = { master: 12, medals: 4, feats: 9, cash: 1800 };
    expect(read(room({ owe: good })).owe).toEqual(good);
  });

  it('keeps no cup from a road or a class that is not there', () => {
    const last = { cls: 0, div: 1, of: 4, pts: Array(ROSTER.length + 1).fill(3) };
    expect(read(room({ last })).last).toEqual(last);
    for (const bad of [{ cls: T.CLASSES }, { div: T.ROADS }, { of: 0 }, { pts: [1] }])
      expect(read(room({ last: { ...last, ...bad } })).last).toBeNull();
  });
});
