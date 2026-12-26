// G03: power, the one number for "am I strong enough" (docs/养成系统方案.md §4.3): the root of attack times
// defence, and a small part for the numbers that are capped. 1000 is a career without the lab. Outside the sim,
// which never sees it.

import type { Save } from '../../meta';
import { CAPS } from '../../sim/build';
import { LAB_TOP } from '../../sim/classes';
import type { Adds } from './dept';
import { LAB_FROM } from '../../raceOpts';
import { climb, eased, foeOf, raceClass, total, type Total } from './build';
import { classOf } from './price';
import type { Lab } from './run';

/** What a capped number adds to power, held to its cap: a percent per m/s, and at the cap 3% for getting up to
 *  speed, 1.5% for the shove and 1% for the steering. That is their order in the probe (G00), at a part of their
 *  weight: the rivals' number has none of them in it. */
const SMALL = { top: 1e-5, accel: 1e-4, push: 5e-5, steer: 5e-5 };

export function powerOf(t: Total, cls: number): number {
  const held = (k: 'accel' | 'push' | 'steer') => SMALL[k] * Math.min(t[k], CAPS[k] - 1000);
  const small = SMALL.top * Math.min(t.top, LAB_TOP[cls]) + held('accel') + held('push') + held('steer');
  return Math.round(Math.sqrt((1000 + t.attack + t.packed) * (1000 + t.defence)) * (1 + small));
}

/** The player's power now, with `more` bought on top. */
export const power = (lab: Lab, save: Save, now: number, more: Adds = {}): number =>
  powerOf(total([...lab.adds(save, now).map((a) => a.add), more]), classOf(save));

/** The power now, and with `more` on top: what a page says next to a price. The departments are asked once (X06). */
export function powers(lab: Lab, save: Save, now: number, more: Adds): [was: number, will: number] {
  const adds: Adds[] = lab.adds(save, now).map((a) => a.add);
  const cls = classOf(save);
  return [powerOf(total(adds), cls), powerOf(total([...adds, more]), cls)];
}

/** Recommended is a little under level: there the bot is on the podium about every other race. */
export const LEVEL = 0.95;

/** The power recommended for a season of class `cls`. */
export const recommended = (cls: number, tier: number): number => Math.round(foeOf(cls, tier) * LEVEL);

/**
 * What the career's next cup asks for, or null while power counts for nothing. The licence's harder rivals
 * (`HARD`) are not in it: they are what makes the recommended power a race every other time. The endless levels are,
 * and so is what a career older than the lab is let off (`eased`).
 */
export function asked(lab: Lab, save: Save): number | null {
  const cls = raceClass(lab, save);
  if (save.races < LAB_FROM || cls === undefined || !lab.whole) return null;
  return Math.round(recommended(cls, save.tier) * climb(save, cls, save.tier) * eased(save, cls, save.tier));
}
