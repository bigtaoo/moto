// G17: the licence classes' five weapons, and what a weapon's own stars do. Each kind does its one thing; stars go
// with the weapon and not with the rider; a race on each has a golden hash of its own.
import './classParts'; // the class rules, which come with the lab (classSlot.ts)
import { describe, expect, it } from 'vitest';
import { ARM, onRoad } from './armKnacks';
import { type ArmBuild, type ArmFx, NEW_ARMS, type NewArm } from './arms';
import { botInput } from './bot';
import { PLAIN } from './build';
import { crash } from './combat';
import * as C from './config';
import { OIL } from './fun';
import { hashState } from './hash';
import { playReplay, Recorder } from './replay';
import type { Rider, SimEvent } from './types';
import { World } from './world';

const KINDS = Object.keys(NEW_ARMS) as NewArm[];
type Arms = Partial<Record<C.WeaponKind, ArmBuild>>;

interface Duel {
  w: World;
  p: Rider;
  a: Rider;
  b: Rider;
}

/** Five seconds into a race, `a` at the player's right elbow and `b` out of it, everyone else far behind. */
function duel(kind: C.WeaponKind | null, arms?: Arms): Duel {
  const w = new World({ seed: 3, vehicle: 2, build: arms ? { ...PLAIN, arms } : undefined });
  for (let i = 0; i < 5 * C.TICK_HZ; i++) {
    botInput(w, 1);
    w.step();
  }
  w.events.length = w.cars.length = w.pickups.length = w.slicks.length = 0;
  const p = w.player;
  for (const r of w.riders) {
    if (r.isPlayer) continue;
    r.z = p.z - 60 - 9 * r.id;
    if (r.thug) r.state = 'away';
  }
  const [a, b] = w.riders.filter((r) => !r.isPlayer && !r.thug);
  p.state = 'ride';
  p.x = -3;
  p.speed = p.top * 0.8;
  p.vx = p.airT = p.invT = p.stagT = p.atkT = 0;
  arm(w, kind);
  beside(p, a, 1.3, 0.2);
  return { w, p, a, b };
}

/** Put `kind` in the player's hand, ready to swing. */
function arm(w: World, kind: C.WeaponKind | null): void {
  const p = w.player;
  p.weapon = kind;
  p.strap = false;
  p.ammo = C.GEAR.shots;
  p.atkCd = p.atkT = 0;
}

function beside(p: Rider, r: Rider, dx: number, dz: number): void {
  r.state = 'ride';
  r.x = p.x + dx;
  r.z = p.z + dz;
  r.speed = p.speed;
  r.hp = 50;
  r.weapon = null;
  r.atkCd = 99;
  r.vx = r.airT = r.invT = r.stagT = r.blindT = r.atkT = 0;
}

/** Swing (or throw) once and give the race `ticks`; every event of it. */
function swing(w: World, ticks = 12): SimEvent[] {
  const all: SimEvent[] = [];
  w.input.attack = true;
  for (let i = 0; i < ticks; i++) {
    w.step();
    w.input.attack = false;
    all.push(...w.events);
    w.events.length = 0;
  }
  return all;
}

const hits = (e: SimEvent[]): number[] => e.flatMap((x) => (x.type === 'hit' && x.from === 0 ? [x.to] : []));
/** What one blow with `kind` takes off the rider beside. */
function hurt(kind: C.WeaponKind | null, arms?: Arms): number {
  const d = duel(kind, arms);
  swing(d.w);
  return 50 - d.a.hp;
}
const stars = (kind: C.WeaponKind, fx: ArmBuild['fx'], dealt = 1000): Arms => ({ [kind]: { dealt, fx } });

// hash after 60 s of a bot race with the weapon in hand from the start, at SIM_VERSION 56 (57 moved none)
const GOLDEN: Record<NewArm, string> = {
  plunger: '54314b47',
  baguette: '9141497b',
  hammer: 'bb43096f',
  mop: 'fd105aa3',
  sign: 'dd92981e',
};

describe('the classes’ weapons', () => {
  it.each(KINDS)('%s: runs the same race every time, and replays to it', (kind) => {
    const cls = NEW_ARMS[kind].cls ?? 0;
    // from class A on by the road it was on at the time (G18b gave those classes roads and rules of their own)
    const road = cls >= 3 ? { road: 5 } : {};
    const build = { ...PLAIN, arms: stars(kind, { stun: 9 }) };
    const opts = { seed: 9, cls, arms: cls, div: 1, weapon: kind, build, ...road };
    const w = new World(opts);
    const rec = new Recorder(opts);
    while (!w.over && w.tick < 60 * C.TICK_HZ) {
      botInput(w, 1, true);
      rec.capture(w);
      w.step();
      w.events.length = 0;
    }
    expect(hashState(w)).toBe(GOLDEN[kind]);
    expect(playReplay(rec.finish(w)).hash).toBe(GOLDEN[kind]);
  });

  it('lie on the road only where the class has opened them', () => {
    const seen = (cls: number): Set<C.WeaponKind> =>
      new Set(Array.from({ length: 2000 }, (_, i) => onRoad(i / 2000, cls)));
    for (let cls = 0; cls <= 6; cls++)
      for (const k of KINDS) expect(seen(cls).has(k), `${k} in class ${cls}`).toBe((NEW_ARMS[k].cls ?? 9) <= cls);
    // the rest keep their old odds against each other
    for (let i = 0; i < 100; i++) expect(onRoad(ARM.share + (i / 100) * (1 - ARM.share), 6)).toBe(onRoad(i / 100, 0));
  });

  it('never turn up in a race that does not ask for them', () => {
    const w = new World({ seed: 21, cls: 6 });
    for (let i = 0; i < 900; i++) w.step();
    const kinds = [...w.pickups.map((x) => x.kind), ...w.riders.map((r) => r.weapon)];
    expect(kinds.some((k) => k && k in NEW_ARMS)).toBe(false);
  });
});

describe('each does its one thing', () => {
  it('plunger: hauls them in and takes some of their pace', () => {
    const d = duel('plunger');
    const f = duel('bat');
    swing(d.w);
    swing(f.w);
    expect(f.a.x - d.a.x).toBeGreaterThan(1);
    expect(d.a.speed).toBeLessThan(f.a.speed * 0.85);
    expect(d.p.speed).toBeGreaterThan(f.p.speed);
    expect(d.p.speed).toBeLessThanOrEqual(d.p.top);
  });

  it('baguette: hits hard three times, and then it is crumbs', () => {
    expect(hurt('baguette')).toBeGreaterThan(hurt('bat'));
    const d = duel('baguette');
    const broke: number[] = [];
    for (let n = 1; n <= 3; n++) {
      d.p.atkCd = 0;
      beside(d.p, d.a, 1.3, 0.2);
      if (swing(d.w).some((e) => e.type === 'broke' && e.kind === 'baguette')) broke.push(n);
    }
    expect(broke).toEqual([3]);
    expect(d.p.weapon).toBeNull();
  });

  it('hammer: hurts no more than a fist, shoves further than anything', () => {
    expect(hurt('hammer')).toBe(hurt(null));
    const shove = (k: C.WeaponKind): number => {
      const d = duel(k);
      let most = 0;
      d.w.input.attack = true;
      for (let i = 0; i < 6; i++) {
        d.w.step();
        most = Math.max(most, d.a.vx);
      }
      return most;
    };
    for (const k of ['pan', 'bat', 'sign'] as const) expect(shove('hammer')).toBeGreaterThan(shove(k) * 1.5);
  });

  it('hammer: sends the body further to the side', () => {
    const out = (k: C.WeaponKind): number => {
      const d = duel(k);
      d.a.hp = 0.5;
      const e = swing(d.w).find((x) => x.type === 'crash' && x.rider === d.a.id);
      expect(e).toMatchObject({ cause: 'ko', arm: k });
      return e?.type === 'crash' ? e.vx : 0;
    };
    expect(out('hammer')).toBeCloseTo(out('bat') * ARM.hammer.fling, 5);
  });

  it('mop: reaches past a bat, and leaves the road wet', () => {
    const far = (k: C.WeaponKind): Duel => {
      const d = duel(k);
      beside(d.p, d.a, 5.5, 0.2);
      return d;
    };
    const [m, b] = [far('mop'), far('bat')];
    expect(hits(swing(m.w))).toEqual([m.a.id]);
    expect(hits(swing(b.w))).toEqual([]);
    expect(m.w.slicks).toHaveLength(1);
    expect(m.w.slicks[0]).toMatchObject({ wet: true, by: 0 });
    expect(m.w.slicks[0].z).toBeLessThan(m.p.z);
  });

  it('mop: the wet patch trips who rides over it, and dries', () => {
    const d = duel('mop');
    swing(d.w);
    const s = d.w.slicks[0];
    beside(d.p, d.b, 0, 0);
    d.b.x = s.x;
    d.b.z = s.z - 1;
    const e: SimEvent[] = [];
    for (let i = 0; i < 6; i++) {
      d.w.step();
      e.push(...d.w.events);
      d.w.events.length = 0;
    }
    expect(e.some((x) => x.type === 'crash' && x.rider === d.b.id && x.cause === 'puddle')).toBe(true);
    for (let i = 0; i < ARM.mop.life; i++) d.w.step();
    expect(d.w.slicks.includes(s)).toBe(false);
  });

  it('sign: slower than a bat, and goes through a second rider', () => {
    const two = (k: C.WeaponKind): number => {
      const d = duel(k);
      beside(d.p, d.b, 1.6, 0.6);
      return hits(swing(d.w)).length;
    };
    expect(two('sign')).toBe(2);
    expect(two('bat')).toBe(1);
    const wait = (k: C.WeaponKind): number => {
      const d = duel(k);
      swing(d.w, 1);
      return d.p.atkCd;
    };
    expect(wait('sign')).toBeGreaterThan(wait('bat') * 1.5);
  });
});

describe('a weapon’s stars', () => {
  const more = (kind: C.WeaponKind, fx: ArmBuild['fx'], prep: (d: Duel) => void = () => {}) => {
    const run = (on: boolean): Duel & { e: SimEvent[] } => {
      const d = duel(kind, on ? stars(kind, fx) : undefined);
      prep(d);
      return { ...d, e: swing(d.w) };
    };
    return [run(true), run(false)];
  };

  it('go with the weapon: not with a swap, and back with the same kind off the road', () => {
    const five = stars('pan', { stun: 15, sweep: 1 }, 2500);
    expect(hurt('pan', five)).toBeGreaterThan(hurt('pan') * 2);
    expect(hurt('bat', five)).toBe(hurt('bat'));
    expect(hurt(null, five)).toBe(hurt(null));
    // came in with a bat, takes a pan off the road
    const d = duel('bat', five);
    d.w.pickups.push({ id: 9999, x: d.p.x, z: d.p.z + 1, kind: 'pan' } as World['pickups'][number]);
    d.p.weapon = null;
    beside(d.p, d.a, 1.3, -40);
    for (let i = 0; i < 6; i++) d.w.step();
    expect(d.p.weapon).toBe('pan');
    d.p.atkCd = 0;
    beside(d.p, d.a, 1.3, 0.2);
    swing(d.w);
    expect(50 - d.a.hp).toBe(hurt('pan', five));
  });

  it('are the player’s: a rival with the same pan has none', () => {
    const d = duel(null, stars('pan', { stun: 15 }, 5000));
    d.a.weapon = 'pan';
    const plain = duel(null);
    plain.a.weapon = 'pan';
    for (const x of [d, plain]) {
      x.a.atkCd = 0;
      for (let i = 0; i < 60; i++) x.w.step();
    }
    expect(d.p.hp).toBe(plain.p.hp);
  });

  it('stun, slow and blind the victim', () => {
    const [s, s0] = more('pan', { stun: 15 });
    expect(s.a.stagT).toBeGreaterThan(s0.a.stagT + 10);
    const [l, l0] = more('plunger', { slow: 120 });
    expect(l.a.speed).toBeLessThan(l0.a.speed);
    const [b, b0] = more('plunger', { blind: 45 });
    expect(b.a.blindT).toBeGreaterThan(30);
    expect(b0.a.blindT).toBe(0);
  });

  it('push harder, reach further, strike sooner', () => {
    const [p, p0] = more('hammer', { push: 250 });
    expect(p.a.x).toBeGreaterThan(p0.a.x);
    const [r, r0] = more('bat', { reach: 300 }, (d) => beside(d.p, d.a, 5.25, 0.2));
    expect([hits(r.e).length, hits(r0.e).length]).toEqual([1, 0]);
    const [c, c0] = more('noodle', { cd: 250 });
    expect(c.p.atkCd).toBeLessThan(c0.p.atkCd);
  });

  it('sweep a second rider', () => {
    const [s, s0] = more('hammer', { sweep: 1 }, (d) => beside(d.p, d.b, 1.6, 0.6));
    expect([hits(s.e).length, hits(s0.e).length]).toEqual([2, 1]);
  });

  it('give one more go: a second cone, a second pour, five bites of the loaf', () => {
    for (const kind of ['cone', 'oil', 'baguette'] as const) {
      const n = kind === 'baguette' ? 2 : 1;
      const w = new World({ seed: 4, weapon: kind, build: { ...PLAIN, arms: stars(kind, { uses: n }) } });
      expect(w.player.ammo, kind).toBe((C.WEAPON[kind].uses ?? 1) + n);
    }
    const d = duel('oil', stars('oil', { uses: 1 }));
    d.p.ammo = 2;
    swing(d.w, 3);
    expect(d.p.weapon).toBe('oil');
    d.p.atkCd = 0;
    swing(d.w, 3);
    expect(d.p.weapon).toBeNull();
    expect(d.w.slicks).toHaveLength(2);
  });

  it('make the loaf’s last blow the big one', () => {
    const last = (fx: Partial<Record<ArmFx, number>>, ammo: number): number => {
      const d = duel('baguette', stars('baguette', fx));
      d.p.ammo = ammo;
      swing(d.w);
      return 50 - d.a.hp;
    };
    expect(last({ last: 2 }, 1)).toBeGreaterThan(last({}, 1));
    expect(last({ last: 2 }, 2)).toBe(last({}, 2));
  });

  it('spill wider', () => {
    const [m] = more('mop', { big: 500 });
    expect(m.w.slicks[0].big).toBe(500);
    const at = (big: boolean): boolean => {
      const d = duel('mop', big ? stars('mop', { big: 500 }) : undefined);
      swing(d.w);
      const s = d.w.slicks[0];
      beside(d.p, d.b, 0, 0);
      d.b.x = s.x + OIL.halfW * 1.3;
      d.b.z = s.z - 1;
      for (let i = 0; i < 4; i++) d.w.step();
      return d.b.state !== 'ride';
    };
    expect([at(true), at(false)]).toEqual([true, false]);
  });

  it('keep the sign in the hand', () => {
    const [k, k0] = [true, false].map((on) => {
      const d = duel('sign', on ? stars('sign', { keep: 1 }) : undefined);
      beside(d.p, d.a, 1.3, -40);
      crash(d.w, d.p, 'car', 0);
      return d.p.weapon;
    });
    expect([k, k0]).toEqual(['sign', null]);
  });
});
