// §3.3.209: what the lab adds to the fields every telemetry event carries (src/telemetry.ts `begin`), which
// hears of it through `labHook.fields` once the rules are in. Its class is not here: the save has that by itself.
import type { Save } from '../../meta';
import { currentScreen } from '../../funnel';
import { heldBack, raceClass } from './build';
import { power } from './power';
import { classOf } from './price';
import type { Lab } from './run';

/** `lab_power`: the player's power. `lab_held`: 1 while a career older than the licences meets rivals of a class
 *  under its own, or none of theirs (`heldBack`). */
export type LabFields = { lab_power: number; lab_held: number };

export const fieldsOf = (lab: Lab, save: Save, now: number): LabFields => ({
  lab_power: power(lab, save, now),
  lab_held: heldBack(save) && raceClass(lab, save) !== classOf(save) ? 1 : 0,
});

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
