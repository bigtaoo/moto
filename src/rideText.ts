// The rides' names and words. The career's six are in the first screen's tables; the licence classes' (G17) are
// late words (src/i18n/late/en.gear.ts), which the screens that name a ride wait for.

import { t, type Key } from './i18n';
import { tl, type LateKey } from './i18n/late';
import { stageName, tierName } from './names';
import { RIDE_PERKS } from './sim/build';
import { DIVISIONS, type OldPerk, SEASON_RIDES, type Vehicle } from './sim/ladder';

/** The classes' letters, as src/i18n/lab.ts has them; past them is the Legend. */
const CLASS = ['D', 'C', 'B', 'A', 'S', 'SS'];

type Said = readonly [name: string, what: string];

/** A ride's name in the player's language. */
export const rideName = (i: number): string => (i < SEASON_RIDES ? t(`ride${i}` as Key) : tl(`ride${i}` as LateKey));

/** What the garage says of it. */
export const rideBlurb = (i: number): string => (i < SEASON_RIDES ? t(`blurb${i}` as Key) : tl(`blurb${i}` as LateKey));

/** Its knack's name and line. `old`: the career's rides' (src/i18n/talk.en.ts), once they are here. */
export function knackText(perk: Vehicle['perk'], old: Record<OldPerk, Said> | undefined): Said | undefined {
  if (!(RIDE_PERKS as readonly string[]).includes(perk)) return old?.[perk as OldPerk];
  return [tl(`kn_${perk}` as LateKey), tl(`kn_${perk}_is` as LateKey)];
}

/** What opens it: the stage of the career, or the licence class. */
export function rideOpens(v: Vehicle, reborn: number): string {
  if (v.cls === undefined)
    return stageName(v.rung % DIVISIONS.length, Math.floor(v.rung / DIVISIONS.length), 0, reborn);
  return CLASS[v.cls] ? tl('rideCls', { c: CLASS[v.cls] }) : tierName(2);
}
