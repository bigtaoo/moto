// G10: the exam, the skip, the promotion, and what a career rebuilt before the licences is given. Through the
// real career and the real lab, with a stand-in for the department the power comes from.
import { beforeEach, describe, expect, it, vi } from 'vitest';
import { rebornPay, type RaceSummary, settleRace, SKIP_PAY } from '../../career';
import { cupRaces, newCup } from '../../cup';
import { gameNow } from '../../clock';
import { pickDiv } from '../../garageRules';
import { parseSave, type Save } from '../../meta';
import { labHook, raceOpts } from '../../raceOpts';
import { examDue, sitting } from '../../rebirthRule';
import { ROSTER } from '../../sim/config';
import { DIVISIONS } from '../../sim/ladder';
import type { World } from '../../sim/world';
import { fieldsOf } from '../core/fields';
import { blockOf, foeNow, foeOf, heldBack, raceClass, SETTLING } from '../core/build';
import type { RaceKind, Shell } from '../core/dept';
import { asked, recommended } from '../core/power';
import { coreOf } from '../core/state';
import { give } from '../core/wallet';
import { unpack } from '../gear/piece';
import { storeOf } from '../gear/store';
import { ENDLESS, hard, MET, SKIP_AT } from './numbers';

const h = vi.hoisted(() => ({ events: [] as [string, Record<string, unknown>][] }));
vi.mock('../../funnel', () => ({ event: (n: string, m: Record<string, unknown>) => h.events.push([n, m]) }));

const { Lab } = await import('../core/run');
const { callOff, examPower, heldPower, officeOf, paperOf, rules, sit, skipDue, skipPower, takeLicence } = await import(
  './rules'
);

/** The player's power, as whatever department gives it. */
let mine = 1000;
const POWER: Shell = {
  id: 'research',
  rules: () => Promise.resolve({ rules: { add: () => ({ attack: mine - 1000, defence: mine - 1000 }) } }),
};
const lab = new Lab([POWER, { id: 'licence', rules: () => Promise.resolve({ rules }) }]);
await lab.preload();

beforeEach(() => {
  h.events.length = 0;
  mine = 1000;
});

const again = (s: Save): Save => parseSave(JSON.stringify(s));
const make = (more: object = {}): Save => parseSave(JSON.stringify({ v: 7, races: 200, cash: 5000, ...more }));
/** In class `cls` by its own exams. */
const earned = (cls: number, more: object = {}): Save =>
  make({ reborn: cls, lab: { licence: { earned: cls } }, ...more });
/** With the class's last title won. */
const champion = (cls: number, more: object = {}): Save =>
  earned(cls, { tier: 2, div: DIVISIONS.length - 1, reach: DIVISIONS.length - 1, endless: 1, ...more });

const BOSS = 3;
/** One race as src/raceEnd.ts settles it, the player `place`d with the boss at `boss`. */
async function race(s: Save, place: number, boss = 2, kind: RaceKind = 'cup') {
  const places = [place];
  for (let p = 1; places.length <= ROSTER.length; p++) if (p !== place) places.push(p);
  const none = Array(ROSTER.length + 1).fill(0);
  const pay = { kos: 0, grudgeKos: 0, shoves: 0, nearPay: 0, chainPay: 0, fines: 0, grudges: [] };
  const w = {
    boss: BOSS,
    riders: Array.from({ length: 8 }, (_, id) => ({ id })),
    placeOf: (r: { id: number }) => (r.id === BOSS ? boss : 9),
    div: { tier: s.tier },
    divIndex: s.div,
    player: { place },
  } as unknown as World;
  const out =
    kind === 'cup' ? settleRace(s, { place, places, ...pay, koPlayer: none, koByPlayer: none } as RaceSummary) : null;
  if (!out) s.races++;
  const end = await lab.settle(s, kind, { w, falls: 0, paid: 0 }, 1);
  return { out, note: end?.notes.find((n) => n.shell.id === 'licence')?.note };
}

describe('the exam', () => {
  it('is one race in the last division against the next class’s first season, and drops the cup begun', () => {
    const s = champion(1);
    s.cup.race = 2;
    s.gate = 1;
    expect(sit(s, 'exam', 1, lab)).toBe(true);
    expect([cupRaces(s.cup), s.cup.race, s.gate, paperOf(s), sitting(s)]).toEqual([1, 0, 0, 'exam', true]);
    expect(raceOpts(s, { chase: false, free: null, n: 0 })).toMatchObject({ div: DIVISIONS.length - 1, endless: 0 });
    expect(examPower(s)).toBe(Math.round(foeOf(2, 0) * 0.95));
    expect(foeNow(s, 1, 2)).toBe(foeOf(2, 0));
  });

  it('cannot be asked for before the last title, in the top class, or once it is passed', () => {
    expect(sit(champion(1, { endless: 0 }), 'exam', 1, lab)).toBe(false);
    expect(sit(champion(6), 'exam', 1, lab)).toBe(false);
    const s = champion(1);
    officeOf(s).passed = true;
    expect(sit(s, 'exam', 1, lab)).toBe(false);
  });

  it('is passed in front of the examiner, wherever that is, and waits for the player', async () => {
    const s = champion(0);
    sit(s, 'exam', 1, lab);
    const { out, note } = await race(s, 4, 5);
    expect(note).toEqual({ paper: 'exam', won: true });
    expect(out?.end).toBeNull();
    expect([s.reborn, officeOf(s).passed, officeOf(s).on, cupRaces(s.cup) > 1]).toEqual([0, true, null, true]);
    expect(h.events[0]).toEqual(['class_exam', { cls: 0, power: 1000, place: 4, asked: examPower(s), won: 1 }]);
    expect(rules.dot?.(s, 1)).toBe(1);
    expect(officeOf(again(s)).passed).toBe(true);
  });

  it('costs nothing behind them, and can be ridden again at once', async () => {
    const s = champion(0);
    sit(s, 'exam', 1, lab);
    const { out, note } = await race(s, 3, 2);
    expect([note, out?.end]).toEqual([{ paper: 'exam', won: false }, null]);
    expect([officeOf(s).passed, examDue(s), s.endless, s.tier]).toEqual([false, true, 1, 2]);
    expect(sit(s, 'exam', 1, lab)).toBe(true);
  });

  it('is called off, or forgotten when an ordinary race came between', async () => {
    const s = champion(0);
    sit(s, 'exam', 1, lab);
    callOff(s);
    expect([paperOf(s), officeOf(s).on]).toEqual([null, null]);
    sit(s, 'exam', 1, lab);
    s.cup = newCup(); // what a reload makes of it (src/meta.ts)
    await race(s, 5, 2, 'free');
    expect(officeOf(s).on).not.toBeNull();
    expect((await race(s, 1)).note).toBeNull();
    expect([officeOf(s).on, officeOf(s).passed]).toEqual([null, false]);
  });
});

describe('no way round the ladder (§3.3.205)', () => {
  it('skips a cup at the furthest division only, and moves nowhere once asked for', async () => {
    const s = earned(1, { div: 2, reach: 2 });
    mine = skipPower(s);
    expect(pickDiv(s, 0)).toBe(true);
    expect([skipDue(s, 1, lab), sit(s, 'skip', 1, lab)]).toEqual([false, false]);
    expect(pickDiv(s, 2)).toBe(true);
    expect(sit(s, 'skip', 1, lab)).toBe(true);
    // asked for first, then back down: the same crate every race
    expect([pickDiv(s, 0), s.div]).toEqual([false, 2]);
    const iron = coreOf(s).boxes.iron ?? 0;
    await race(s, 1);
    expect([s.div, paperOf(s)]).toEqual([3, null]);
    expect((coreOf(s).boxes.iron ?? 0) - iron).toBeLessThanOrEqual(1);
    expect(skipDue(s, 1, lab)).toBe(true);
  });

  it('gives back the division and the near miss when the exam is called off', () => {
    const s = again(champion(0, { div: 1, gate: 1 }));
    expect([s.div, s.gate]).toEqual([1, 1]);
    sit(s, 'exam', 1, lab);
    expect([s.div, s.gate]).toEqual([DIVISIONS.length - 1, 0]);
    expect(pickDiv(s, 0)).toBe(false);
    callOff(s);
    expect([s.div, s.gate, paperOf(s), cupRaces(s.cup)]).toEqual([1, 1, null, 4]);
    // a reload drops the single race and not what it is owed: asked for again, still the same to give back
    sit(s, 'exam', 1, lab);
    const back = again(s);
    expect(paperOf(back)).toBeNull();
    sit(back, 'exam', 1, lab);
    callOff(back);
    expect([back.div, back.gate]).toEqual([1, 1]);
  });

  it('gives back the cup begun when the exam is called off, and when a reload drops it (§3.3.215)', async () => {
    const begun = (): Save => {
      const s = again(champion(0, { div: 1, gate: 1 }));
      s.cup.race = 3;
      s.cup.pts[0] = 2;
      s.cup.pts[4] = 19;
      return s;
    };
    const was = begun();
    const s = begun();
    sit(s, 'exam', 1, lab);
    expect(sit(s, 'exam', 1, lab)).toBe(true); // asked for twice: still the cup it broke off
    const back = again(s);
    callOff(s);
    expect([s.cup, s.div, s.gate, officeOf(s).on]).toEqual([was.cup, 1, 1, null]);
    // a reload is the exam called off: the cup, where it was run, and nothing left for the next race to be
    expect([back.cup, back.div, back.gate, officeOf(back).on]).toEqual([was.cup, 1, 1, null]);
    expect((await race(back, 1)).note).toBeNull(); // the cup's own boss race
    // ridden, the cup is gone, as the page says
    const lost = begun();
    sit(lost, 'exam', 1, lab);
    await race(lost, 3, 2);
    expect([lost.cup, officeOf(lost).on]).toEqual([newCup(), null]);
  });

  it('gives back what a save written before §3.3.215 still knows, and a cup to go on with (X04)', () => {
    const paper = { paper: 'exam' };
    for (const [on, is] of [
      [{ ...paper }, [DIVISIONS.length - 1, 0]], // before §3.3.205 neither was kept
      [{ ...paper, div: 1, gate: 1 }, [1, 1]],
    ] as const) {
      const s = champion(0);
      sit(s, 'exam', 1, lab);
      Object.assign(s.lab.licence as object, { on: { ...on, races: s.races } });
      const back = again(s);
      expect([[back.div, back.gate], back.cup, officeOf(back).on]).toEqual([is, newCup(), null]);
      // the version before had read it once already: the single race gone, the desk still waiting
      const read = again(Object.assign(champion(0), { cup: newCup(), lab: s.lab }));
      expect([[read.div, read.gate], read.cup, officeOf(read).on]).toEqual([is, newCup(), null]);
    }
  });

  it('leaves a skipped cup asked for, and an exam already ridden past, as they are (X04)', () => {
    const s = earned(1, { div: 2, reach: 2 });
    Object.assign(s.lab.licence as object, { on: { paper: 'skip', races: s.races } });
    expect(officeOf(again(s)).on).toMatchObject({ paper: 'skip' });
    const past = champion(0, { div: 3 });
    past.cup.race = 1;
    Object.assign(past.lab.licence as object, { on: { paper: 'exam', races: past.races - 1, div: 0, gate: 1 } });
    expect([again(past).div, again(past).cup.race]).toEqual([3, 1]);
  });

  it('takes no broken cup back', () => {
    for (const cup of [undefined, null, 'x', {}, { race: 9, pts: ['a', -3] }, { race: 'z', pts: [0.5], of: 1 }]) {
      const s = champion(0);
      sit(s, 'exam', 1, lab);
      Object.assign(s.lab.licence as object, { on: { paper: 'exam', races: s.races, div: 1, gate: 0, cup } });
      const back = again(s);
      callOff(s);
      for (const x of [s, back]) {
        expect(cupRaces(x.cup)).toBe(4);
        expect(x.cup.race).toBeGreaterThanOrEqual(0);
        expect(x.cup.race).toBeLessThanOrEqual(4);
        expect(x.cup.pts.every((p) => Number.isInteger(p) && p >= 0)).toBe(true);
      }
    }
  });

  it('leaves the save as it is when what to give back is missing or broken', () => {
    for (const bad of [{}, { div: -1, gate: 'x' }, { div: 99, gate: 99 }, { div: null, gate: Number.NaN }]) {
      const s = champion(0);
      sit(s, 'exam', 1, lab);
      Object.assign(s.lab.licence as object, { on: { paper: 'exam', races: s.races, ...bad } });
      expect(() => callOff(s)).not.toThrow();
      expect([s.div, s.gate]).toEqual([DIVISIONS.length - 1, 0]);
    }
  });
});

describe('the promotion', () => {
  it('gives the class, its pay, its paint and a safe crate; the cash, the rides and the lab stay', () => {
    const s = champion(0, { garage: { cur: 2, owned: [0, 1, 2] }, up: { top: 5, steer: 3, hp: 2 } });
    s.lab.research = { strike: [5, 5, 5] };
    give(s, { data: 77 }, 'core.bonus');
    expect(takeLicence(s, 1)).toBeNull(); // not without the exam
    officeOf(s).passed = true;
    const p = takeLicence(s, 1);
    expect(p).toMatchObject({ n: 1, was: 1, pay: 1.7 });
    expect([s.reborn, s.cash, s.garage.owned, s.lab.research]).toEqual([1, 5000, [0, 1, 2], { strike: [5, 5, 5] }]);
    expect([coreOf(s).data, coreOf(s).boxes.safe]).toEqual([77, 1]);
    expect([s.tier, s.div, s.endless, s.up]).toEqual([0, 0, 0, { top: 0, steer: 0, hp: 0 }]);
    expect(officeOf(s)).toEqual({ earned: 1, passed: false, on: null });
    expect(heldBack(s)).toBe(false);
    expect(h.events.find((e) => e[0] === 'class_up')?.[1]).toMatchObject({ cls: 1, pay: 1.7, endless: 1, cash: 5000 });
    expect(takeLicence(s, 1)).toBeNull();
  });

  it('brings gear of its quality for the slots that need it most, two from class B to S and one after (§3.3.220, §3.3.284)', () => {
    for (const from of [0, 1, 2, 3, 4, 5]) {
      const s = champion(from);
      s.lab.gear = {};
      officeOf(s).passed = true;
      const n = takeLicence(s, 1)?.n ?? 0;
      const got = storeOf(s).bag.map((x) => unpack(x)?.q ?? -1);
      expect(got, `${n}`).toHaveLength([0, 0, 2, 2, 2, 1, 1][n]);
      for (const q of got) expect(q).toBeGreaterThanOrEqual(Math.min(5, n));
    }
  });

  it('is there for all seven classes, and no further', () => {
    const s = champion(5);
    officeOf(s).passed = true;
    expect(takeLicence(s, 1)?.n).toBe(6);
    Object.assign(s, { tier: 2, endless: 9 });
    officeOf(s).passed = true;
    expect(takeLicence(s, 1)).toBeNull();
  });
});

describe('the skip', () => {
  const strong = (s: Save): Save => {
    mine = skipPower(s) + 1;
    return s;
  };

  it('is offered at 1.3 times the recommended power, above class D, between cups', () => {
    const s = strong(earned(1));
    expect(skipPower(s)).toBe(Math.ceil(recommended(1, 0) * SKIP_AT));
    expect(skipDue(s, 1, lab)).toBe(true);
    mine -= 3;
    expect(skipDue(s, 1, lab)).toBe(false);
    for (const more of [{ cup: { race: 1, pts: Array(8).fill(0) } }, { gate: 1, div: 4, tier: 1, reach: 4 }])
      expect(skipDue(strong(earned(1, more)), 1, lab), JSON.stringify(more)).toBe(false);
    expect(skipDue(strong(champion(1)), 1, lab)).toBe(false);
    expect(skipDue(strong(earned(0, { tier: 1 })), 1, lab)).toBe(false);
  });

  it('takes the whole cup for first place, at six tenths of the bonus', async () => {
    const full = async (skip: boolean) => {
      const s = strong(earned(1));
      if (skip) expect(sit(s, 'skip', 1, lab)).toBe(true);
      else s.cup = { ...newCup(), race: cupRaces(newCup()) - 1, pts: [90, 0, 0, 0, 0, 0, 0, 0] };
      const r = await race(s, 1);
      return { s, ...r };
    };
    const [a, b] = [await full(false), await full(true)];
    expect(b.out?.end?.promoted).toBe(true);
    expect([a.s.div, b.s.div]).toEqual([1, 1]);
    expect(b.out?.end?.bonus).toBe(Math.round((a.out?.end?.bonus ?? 0) * SKIP_PAY));
    expect(b.note).toEqual({ paper: 'skip', won: true });
    expect(h.events.find((e) => e[0] === 'skip_cup')?.[1]).toMatchObject({ cls: 1, tier: 0, div: 0, won: 1 });
  });

  it('costs nothing for second', async () => {
    const s = strong(earned(1));
    sit(s, 'skip', 1, lab);
    const { out, note } = await race(s, 2, 1);
    expect([out?.end, note, s.div, s.cup.race]).toEqual([null, { paper: 'skip', won: false }, 0, 0]);
    expect(cupRaces(s.cup)).toBeGreaterThan(1);
  });
});

describe('a career rebuilt before the licences', () => {
  const rebuilt = (n: number, more: object = {}): Save => make({ reborn: n, ...more });

  it('is in its class, keeps its count past the last one, and finds safe crates', () => {
    for (const [n, cls, safe] of [
      [1, 1, 1],
      [2, 2, 1],
      [4, 4, 2],
      [9, 6, 3],
    ]) {
      const s = rebuilt(n);
      lab.enter(s, 1);
      expect([s.reborn, coreOf(s).boxes.safe], String(n)).toEqual([n, safe]);
      expect(rebornPay(n)).toBe(rebornPay(cls));
      lab.enter(s, 1);
      expect(coreOf(s).boxes.safe).toBe(safe);
    }
  });

  it('meets the highest class its power is up to, and the old rivals below class D’s', () => {
    const s = rebuilt(4, { tier: 1 });
    const at = (p: number) => {
      mine = p;
      return raceClass(lab, s);
    };
    expect(at(1000)).toBeUndefined();
    // §3.3.207: up to them as they are, the licence's harder rivals and not the table's
    const asks = (cls: number) => Math.ceil(foeOf(cls, 1) * hard(cls, 1) * MET);
    expect(at(asks(0))).toBe(0);
    expect(at(asks(2))).toBe(2);
    expect(fieldsOf(lab, s, 1)).toMatchObject({ lab_power: asks(2), lab_held: 1 });
    expect(heldPower(s, lab)).toBe(asks(4));
    expect(at(asks(4))).toBe(4);
    expect(heldPower(s, lab)).toBe(0);
    expect(fieldsOf(lab, s, 1).lab_held).toBe(0);
    expect(heldPower(earned(4), lab)).toBe(0);
  });

  it('settles in first, like any career older than the lab, except in the exam', () => {
    const s = champion(1, { lab: { core: { played: 200 }, licence: { earned: 1 } } });
    expect(s.races - 200).toBeLessThan(SETTLING);
    expect(raceClass(lab, s)).toBeUndefined();
    sit(s, 'exam', 1, lab);
    expect(raceClass(lab, s)).toBe(1);
  });

  it('is its own class’s from the next exam on', () => {
    const s = champion(2);
    s.lab.licence = {};
    expect(heldBack(s)).toBe(true);
    officeOf(s).passed = true;
    takeLicence(s, 1);
    expect([s.reborn, heldBack(s), raceClass(lab, s)]).toEqual([3, false, 3]);
    expect(fieldsOf(lab, s, 1).lab_held).toBe(0);
  });
});

describe('the rivals', () => {
  it('are harder than the table above class D, and by every endless level of the last class', () => {
    const at = (s: Save) => foeNow(s, raceClass(lab, s), s.tier);
    expect(at(earned(0, { tier: 2 }))).toBe(foeOf(0, 2));
    for (const tier of [0, 1, 2]) expect(at(earned(1, { tier }))).toBe(foeOf(1, tier) * hard(1, tier));
    expect(at(champion(5, { endless: 4 }))).toBe(foeOf(5, 2) * hard(5, 2));
    expect(at(champion(6, { endless: 4 })) / at(champion(6, { endless: 0 }))).toBeCloseTo(ENDLESS ** 4);
    // and the power asked for climbs with them, so the gap line does not say an endless rival is easy
    expect(asked(lab, champion(6, { endless: 4 }))).toBe(Math.round(recommended(6, 2) * ENDLESS ** 4));
    expect(asked(lab, earned(1, { tier: 1 }))).toBe(recommended(1, 1));
  });

  it('reach the race as weaker numbers of the player’s own', () => {
    mine = 11_000;
    const dealt = (s: Save) => blockOf(lab, s, s.tier, gameNow())?.build?.dealt ?? 0;
    expect(dealt(champion(6, { endless: 3 }))).toBeLessThan(dealt(champion(6, { endless: 0 })));
  });
});

describe('the office', () => {
  it('opens with the second season, or at once for a career past class D', () => {
    expect([make(), make({ tier: 1 }), make({ reborn: 1 })].map((s) => rules.open?.(s, 1))).toEqual([
      false,
      true,
      true,
    ]);
  });

  it('mends a broken record', () => {
    const s = make({ lab: { licence: { earned: 'x', passed: 1, on: { paper: 'exam' } } } });
    expect(officeOf(s)).toEqual({ earned: 0, passed: false, on: null });
  });

  it('wears a dot for an exam the player is up to, not for one that is still too hard', () => {
    const s = champion(0);
    expect(rules.dot?.(s, 1)).toBe(0);
    expect(rules.dot?.(make({ tier: 1 }), 1)).toBe(0);
    expect(labHook.over).toBeUndefined();
  });
});
