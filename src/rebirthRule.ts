// The licence's rules that the first screen and the settlement need (G10): whether the exam for the next class
// is due, and what sitting one looks like in the save. The promotion itself is src/rebirth.ts, the office
// src/lab/licence/. Until G10 this was the rebuild's rule (S13): the Legend title, and one endless level more
// each time. Now the title is enough, and it ends at the seventh class.

import { cupRaces } from './cup';
import type { Save } from './meta';
import { TIERS } from './sim/ladder';

/** The last licence class, Legend; `save.reborn` counts promotions and is the class (more, in a save rebuilt
 *  more often than there are classes). */
export const LAST_CLASS = 6;

/** The Legend season is won and there is a class above: the examiner is waiting. */
export const examDue = (save: Save): boolean =>
  save.tier === TIERS.length - 1 && save.endless > 0 && save.reborn < LAST_CLASS;

/** The cup running is the single race of an exam or of a skipped cup (src/lab/licence/rules.ts `sit`). */
export const oneRace = (save: Save): boolean => cupRaces(save.cup) === 1;

/** The next cup race is the exam. */
export const sitting = (save: Save): boolean => oneRace(save) && examDue(save);
