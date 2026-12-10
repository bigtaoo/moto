import { describe, expect, it } from 'vitest';
import { World } from './world';
import type { Rider, SimEvent } from './types';
import { tryAttack, updatePickups } from './combat';
import { updateBoss } from './bossMove';
import { updateHazards } from './hazards';
import * as C from './config';
import { BOSS_MOVE as M, CONE } from './fun';
import { VEHICLES } from './ladder';

/** §3.3.110: the four new weapons, the rides' knacks and the cup bosses' moves. */

function quiet(opts: ConstructorParameters<typeof World>[0] = { seed: 3 }): World {
  const w = new World(opts);
  while (w.countdown > 0) w.step();
  w.cars.length = 0;
  for (const r of w.riders) {
    r.aggr = 0;
    if (!r.isPlayer) r.z = w.player.z - 300;
  }
  w.events.length = 0;
  return w;
}
function set(r: Rider, x: number, z: number): void {
  r.x = r.px = r.wantX = x;
  r.z = r.pz = z;
  r.state = 'ride';
  r.airT = r.atkT = r.atkCd = r.invT = r.stagT = r.blindT = 0;
  r.latV = r.vx = 0;
}
const types = (es: SimEvent[]) => es.map((e) => e.type);

describe('the new weapons', () => {
  it('a thrown cone hits the nearest rider ahead in line and leaves the hand', () => {
    const w = quiet();
    const p = w.player;
    const r = w.riders[1];
    set(p, 0, 100);
    set(r, 0.4, 105);
    p.weapon = 'cone';
    expect(tryAttack(w, p)).toBe(true);
    expect(types(w.events)).toContain('throw');
    expect(types(w.events)).toContain('hit');
    expect(p.weapon).toBeNull();
  });

  it('a rival keeps its cone until someone is in front of it', () => {
    const w = quiet();
    const r = w.riders[1];
    set(r, 0, 100);
    r.weapon = 'cone';
    expect(tryAttack(w, r)).toBe(false);
    expect(r.weapon).toBe('cone');
  });

  it('the extinguisher blinds, runs dry after its shots, and the blind cannot swing', () => {
    const w = quiet();
    const p = w.player;
    const r = w.riders[1];
    p.weapon = 'foam';
    p.ammo = C.GEAR.shots;
    for (let i = 0; i < C.GEAR.shots; i++) {
      set(p, 0, 100);
      set(r, 0.9, 100);
      r.speed = p.speed;
      expect(tryAttack(w, p)).toBe(true);
      for (let k = 0; k < 20 && p.atkT > 0; k++) w.step();
      expect(r.blindT).toBeGreaterThan(0);
      expect(tryAttack(w, r)).toBe(false);
    }
    expect(p.weapon).toBeNull();
  });

  it('the noodle reaches further and waits longer; the chicken comes round quicker', () => {
    expect(C.WEAPON.noodle.reach).toBeGreaterThan(C.WEAPON.bat.reach);
    expect(C.WEAPON.noodle.cd ?? 1).toBeGreaterThan(1);
    expect(C.WEAPON.chicken.cd ?? 1).toBeLessThan(1);
    const cd = (k: C.WeaponKind) => {
      const w = quiet();
      w.player.weapon = k;
      set(w.player, 0, 100);
      tryAttack(w, w.player);
      return w.player.atkCd;
    };
    expect(cd('chicken')).toBeLessThan(cd('pan'));
    expect(cd('noodle')).toBeGreaterThan(cd('pan'));
  });
});

describe('the rides’ knacks', () => {
  it('every ride has its own', () => {
    expect(new Set(VEHICLES.map((v) => v.perk)).size).toBe(VEHICLES.length);
  });

  it('the big basket carries a spare that comes to hand when the first is gone', () => {
    const v = VEHICLES.findIndex((x) => x.perk === 'two');
    const w = quiet({ seed: 3, vehicle: v });
    const p = w.player;
    p.weapon = 'pan';
    w.pickups.length = 0;
    w.pickups.push({ id: w.nextId++, x: p.x, z: p.z, kind: 'chicken' } as (typeof w.pickups)[number]);
    updatePickups(w);
    expect(p.weapon).toBe('pan');
    expect(p.spare).toBe('chicken');
    p.weapon = null;
    updatePickups(w);
    expect(p.weapon).toBe('chicken');
    expect(p.spare).toBeNull();
  });

  it('sure tyres ride straight over oil; a cone still knocks them aside', () => {
    const v = VEHICLES.findIndex((x) => x.perk === 'grip');
    for (const [vehicle, slips] of [
      [v, false],
      [0, true],
    ] as const) {
      const w = quiet({ seed: 3, vehicle });
      const p = w.player;
      set(p, 0, 100);
      w.slicks.push({ id: w.nextId++, x: 0, z: 100, by: 1, t: 100 });
      updateHazards(w);
      expect(p.state !== 'ride').toBe(slips);
      w.events.length = 0;
      set(p, 0, 200);
      w.slicks.length = 0;
      w.slicks.push({ id: w.nextId++, x: 0, z: 200, by: 1, t: 100, cone: true });
      updateHazards(w);
      expect(types(w.events)).toContain('cone');
      expect(p.state).toBe('ride');
      expect(p.stagT).toBe(CONE.stag);
    }
  });
});

describe('the cup boss', () => {
  it('winds up in plain sight before each division’s move, and a boss knocked off loses it', () => {
    for (const div of [0, 1, 2, 3, 4]) {
      const w = quiet({ seed: 5, div, boss: true });
      expect(w.boss).toBeGreaterThan(0);
      const b = w.riders[w.boss];
      const p = w.player;
      set(b, 0, 300);
      set(p, 0, 300 - (M.back[0] + M.back[1]) / 2);
      w.bossCd = 0;
      let wound = -1;
      let moved = -1;
      for (let i = 0; i < 60 && moved < 0; i++) {
        w.tick++;
        updateBoss(w);
        for (const e of w.events) {
          if (e.type === 'bossWind') wound = i;
          if (e.type === 'bossMove') moved = i;
        }
        w.events.length = 0;
      }
      expect(wound).toBeGreaterThanOrEqual(0);
      expect(moved - wound).toBe(M.wind);
      // again, but knocked off half way through the wind-up
      w.bossCd = 0;
      w.bossT = M.wind;
      for (let i = 0; i < M.wind / 2; i++) updateBoss(w);
      b.state = 'down';
      updateBoss(w);
      expect(w.bossT).toBe(0);
      expect(types(w.events)).not.toContain('bossMove');
    }
  });
});
