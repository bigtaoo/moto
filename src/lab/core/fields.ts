// §3.3.209: what the lab adds to the fields every telemetry event carries (src/telemetry.ts `begin`), which
// hears of it through `labHook.fields` once the rules are in. Its class is not here: the save has that by itself.
import type { Save } from '../../meta';
import { currentScreen } from '../../funnel';
import { LAB_FROM } from '../../raceOpts';
import { foeNow, heldBack, raceClass } from './build';
import { power } from './power';
import { classOf } from './price';
import type { Lab } from './run';
import { coreOf } from './state';

/** `lab_power`: the player's power. `lab_held`: 1 while a career older than the licences meets rivals of a class
 *  under its own, or none of theirs (`heldBack`). `lab_lv`: the dummy's level (§3.3.219), 0 without the archive's rules. */
export type LabFields = { lab_power: number; lab_held: number; lab_lv: number };

export const fieldsOf = (lab: Lab, save: Save, now: number): LabFields => ({
  lab_power: power(lab, save, now),
  lab_held: heldBack(save) && raceClass(lab, save) !== classOf(save) ? 1 : 0,
  lab_lv: lab.rules.get('archive')?.level?.(save) ?? 0,
});

/**
 * §3.3.219: what `progression_started` adds. `foe_cls`: the class whose rivals are on the road, -1 for the ones the
 * game had before the lab. `foe_x`: how many times those of class D's first season they are worth, the licence's own
 * numbers and the endless levels in it. `lab_races`: the career's races since the lab was there to be opened, a
 * career older than the lab counted from the day it came.
 */
export function startOf(lab: Lab, save: Save): Record<string, number> {
  try {
    const cls = raceClass(lab, save);
    return {
      foe_cls: cls ?? -1,
      foe_x: Math.round(foeNow(save, cls, save.tier) / 10) / 100,
      lab_races: Math.max(0, save.races - Math.max(coreOf(save).played, LAB_FROM)),
    };
  } catch {
    return {}; // a department that throws takes no race down with it
  }
}

/**
 * A race asks for them once: the sum over the departments is a millisecond on a desktop and several on a phone,
 * and nothing in a race moves it. A department that throws takes no event down with it.
 */
export class FieldsSaid {
  private said: Partial<LabFields> = {};
  /** The career race they were asked for in, or -1 outside one. */
  private race = -1;

  of(ask: () => LabFields, save: Save): Partial<LabFields> {
    const race = currentScreen() === 'race' ? save.races : -1;
    if (race >= 0 && race === this.race) return this.said;
    this.race = race;
    try {
      this.said = ask();
    } catch {
      this.said = {};
    }
    return this.said;
  }
}
