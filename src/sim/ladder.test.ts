import { describe, it, expect } from 'vitest';
import { World } from './world';
import { botInput } from './bot';
import * as C from './config';
import { LAB_TOP } from './classes';
import * as L from './ladder';

// The ladder's numbers as a career meets them: the player's lead per rung and the blows the field lands.
// In src/career.test.ts until §3.3.98.

describe('the ladder', () => {
  /** The player's top speed on what the career owns at a rung, and the fastest rival's there. */
  function tops(div: number, tier: number): { player: number; rival: number } {
    const gear = L.careerGear(div, tier);
    const v = L.VEHICLES[gear.vehicle];
    const s = L.stage(div, tier);
    return {
      player: C.PLAYER_BASE.top + v.top + gear.up.top * L.UPGRADE_STEP.top,
      rival: s.top + Math.max(...C.ROSTER.map((r) => r.top)),
    };
  }

  it('leaves the player a lead that shrinks up the ladder (3.3.54)', () => {
    const leads: number[] = [];
    for (let tier = 0; tier < L.TIERS.length; tier++) {
      for (let div = 0; div < L.DIVISIONS.length; div++) {
        const t = tops(div, tier);
        leads[L.rung(div, tier)] = t.player - t.rival;
      }
    }
    // the table used to be the other way up: 0.9 m/s at the first race, 2.7 at the last
    expect(leads[0]).toBeGreaterThan(leads[leads.length - 1]);
    for (const lead of leads) {
      expect(lead).toBeGreaterThan(Math.min(...L.LEAD) - 0.4); // always a little faster than the rivals
      expect(lead).toBeLessThan(Math.max(...L.LEAD) + 0.4); // but never cruising away from them
    }
  });

  it.each([1, 2, 3, 4, 5, 6])('leaves the same lead in licence class %i (G02)', (cls) => {
    // the rides carry over and the upgrades start again; the lab is worth what the class's rivals gain
    const fastest = Math.max(...L.VEHICLES.map((v) => v.top));
    const leads: number[] = [];
    for (let tier = 0; tier < L.TIERS.length; tier++) {
      for (let div = 0; div < L.DIVISIONS.length; div++) {
        const up = L.careerGear(div, tier).up.top * L.UPGRADE_STEP.top;
        const rival = L.stage(div, tier, 0, cls).top + Math.max(...C.ROSTER.map((r) => r.top));
        leads[L.rung(div, tier)] = C.PLAYER_BASE.top + fastest + up + LAB_TOP[cls] / 1000 - rival - 1;
      }
    }
    expect(leads[0]).toBeGreaterThan(leads[leads.length - 1]);
    for (const lead of leads) {
      expect(lead).toBeGreaterThan(Math.min(...L.LEAD) - 0.4);
      expect(lead).toBeLessThan(Math.max(...L.LEAD) + 0.4);
    }
  });

  // Each season's divisions play out in tests of their own and are kept (G02): in one test the sixty races ran
  // past 90 s on a busy desk. The one that judges them plays out any part that has not run, as in trailDuck.test.ts.
  const SEEDS = 5;
  const kept = new Map<string, number>();
  /** Knockdowns the field lands on the player in one division's races, on the career's own gear. */
  function downs(tier: number, div: number): number {
    const had = kept.get(`${tier}:${div}`);
    if (had !== undefined) return had;
    let ko = 0;
    const gear = L.careerGear(div, tier);
    for (let seed = 1; seed <= SEEDS; seed++) {
      const w = new World({ seed, div, tier, upgrades: gear.up, vehicle: gear.vehicle });
      while (!w.over && w.tick < 400 * C.TICK_HZ) {
        botInput(w, 1, true);
        w.step();
        for (const e of w.events) if (e.type === 'hit' && e.to === 0 && e.ko) ko++;
        w.events.length = 0;
      }
    }
    kept.set(`${tier}:${div}`, ko);
    return ko;
  }
  const LAST = L.TIERS.length - 1;
  for (const tier of [0, LAST])
    for (let div = 0; div < L.DIVISIONS.length; div++)
      it(`plays out season ${tier + 1}, division ${div + 1}`, () => {
        expect(downs(tier, div)).toBeGreaterThanOrEqual(0);
      });

  it('leaves a rival blow worth dodging later in the career, not earlier (3.3.56)', () => {
    // The seasons buy their rivals hit points, the player buys its own faster: before the `dmg` term the
    // field landed 0.7 knockdowns a race in Amateur and 0.4 in Legend, so climbing the ladder made the
    // player safer. Five seeds a division is thin -- these are counted in ones -- so the floor is loose.
    const perRace = (tier: number) =>
      L.DIVISIONS.reduce((n, _, div) => n + downs(tier, div), 0) / (L.DIVISIONS.length * SEEDS);
    const amateur = perRace(0);
    const legend = perRace(LAST);
    expect(L.stage(0, LAST).dmg).toBeGreaterThan(L.stage(0, 0).dmg);
    expect(legend).toBeGreaterThan(amateur);
    expect(legend).toBeLessThan(4); // but the last season is still a race, not a beating
  }, 90_000);
});
