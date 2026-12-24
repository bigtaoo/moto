// §3.3.207: a career rebuilt before the licences meets the highest class it is up to. What it buys must not put it
// in front of rivals it is not up to: the door to a class is measured by the rivals behind it.
import { describe, expect, it, vi } from 'vitest';
import { parseSave, type Save } from '../../meta';
import { LAST_CLASS } from '../../rebirthRule';
import { MET } from '../licence/numbers';
import { foeNow, raceClass } from './build';
import type { Adds } from './dept';
import { power } from './power';
import { Lab } from './run';

vi.mock('../../funnel', () => ({ event: () => {} }));
const { heldPower } = await import('../licence/rules');

let adds: Adds = {};
const lab = new Lab([
  { id: 'research', rules: () => Promise.resolve({ rules: { add: () => adds } }) },
  { id: 'licence', rules: () => Promise.resolve({ rules: {} }) },
]);
await lab.preload();

const held = (reborn: number, tier: number, endless = 0): Save =>
  parseSave(JSON.stringify({ v: 7, races: 200, reborn, tier, endless, lab: { core: { played: 0 } } }));
const strong = (mine: number): Adds => ({ attack: mine - 1000, defence: mine - 1000 });
const CAREERS = Array.from({ length: LAST_CLASS }, (_, i) => i + 1).flatMap((n) => [
  ...[0, 1, 2].map((tier) => held(n, tier)),
  held(n, 2, 5),
]);
const name = (s: Save) => `${s.reborn}.${s.tier}+${s.endless}`;

describe('a career held back', () => {
  it('never buys its way to rivals it is not up to', () => {
    for (const s of CAREERS)
      for (let mine = Math.ceil(MET * 1000); mine < 20_000; mine += 50) {
        adds = strong(mine);
        const cls = raceClass(lab, s);
        expect(mine / foeNow(s, cls, s.tier), `${name(s)} at ${mine}, class ${cls}`).toBeGreaterThanOrEqual(MET - 1e-9);
      }
  });

  it('goes up class by class, and gets to its own', () => {
    for (const s of CAREERS) {
      let last = -1;
      for (let mine = 1000; mine < 30_000; mine += 100) {
        adds = strong(mine);
        const cls = raceClass(lab, s) ?? -1;
        expect(cls, `${name(s)} at ${mine}`).toBeGreaterThanOrEqual(last);
        last = cls;
      }
      expect(last).toBe(s.reborn);
    }
  });

  it('is told the very power that takes it there, as the page counts power', () => {
    for (const s of CAREERS)
      for (const more of [{}, { packed: 400, top: 900, accel: 200, push: 200 }])
        for (let mine = 1000; mine < 30_000; mine += 250) {
          adds = { ...strong(mine), ...more };
          const [asks, has] = [heldPower(s, lab), power(lab, s, 0)];
          if (raceClass(lab, s) === s.reborn) expect(asks).toBe(0);
          else expect(asks, `${name(s)} at ${mine}`).toBeGreaterThan(has);
          if (!asks) continue;
          // as much stronger as the page says, and it is there
          const k = (asks + 2) / has;
          adds = { ...adds, attack: (1000 + (adds.attack ?? 0)) * k * k - 1000 };
          expect(raceClass(lab, s), `${name(s)} from ${mine} to ${asks}`).toBe(s.reborn);
        }
  });
});
