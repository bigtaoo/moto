// Reasons to come back and to push: a daily login streak (paid on the first visit of a UTC day, a rewarded ad
// doubles it) and achievements (each paid once). Pure functions over the save, so they are tested.

import type { Save } from './meta';
import { SEASON_RIDES, TIERS } from './sim/ladder';

export interface Streak {
  /** UTC day (days since 1970) of the last visit, and days in a row up to it. */
  day: number;
  n: number;
  /** What that day's visit paid, and whether an ad doubled it. */
  pay: number;
  doubled: boolean;
  /**
   * T07 (§3.3.127): the run today's visit broke by missing one day (0 if it did not), which can be mended
   * today (src/streakMend.ts), and the UTC week (weekly.ts `weekOf`) of the last mend: one a week.
   */
  lost: number;
  mendWk: number;
}

/** Pay for the 1st, 2nd.. day in a row (the last holds from then on), times the stage's prize multiplier. */
export const STREAK_PAY = [100, 150, 200, 300, 400, 500, 750];

export const newStreak = (): Streak => ({ day: 0, n: 0, pay: 0, doubled: false, lost: 0, mendWk: 0 });

/**
 * What the day's rewards (streak, challenges, first win) are multiplied by at a stage: the root of its prize
 * multiplier. They come per day, not per race, so at the full multiplier (up to ×10.8 at the last stage) a
 * player on three races a day got a third of their cash from them and had nothing left to buy (scripts/career.ts).
 */
export const dayMult = (prize: number): number => Math.sqrt(prize);

/**
 * A visit on `day`: the streak goes on (the last visit was yesterday), starts over (a gap) or stands (today was
 * already counted). Returns the cash it pays, 0 when today was already counted or `pays` is off (a new player,
 * whose first visit is the tutorial race).
 */
export function visit(s: Streak, day: number, mult: number, pays: boolean): number {
  if (s.day === day) return 0;
  s.lost = s.day === day - 2 && s.n >= 2 ? s.n : 0;
  s.n = s.day === day - 1 ? s.n + 1 : 1;
  s.day = day;
  s.doubled = false;
  s.pay = pays ? Math.round(STREAK_PAY[Math.min(s.n, STREAK_PAY.length) - 1] * mult) : 0;
  return s.pay;
}

/** Lifetime counts the achievements need that the save doesn't keep otherwise. */
export interface Life {
  kos: number;
  wins: number;
}

/** What a finished race shows the achievements. */
export interface RaceFacts {
  place: number;
  falls: number;
  kos: number;
  near: number;
  /** Best KO chain. */
  chain: number;
}

interface Achievement {
  /** late words `a_<id>` (the name) and `ad_<id>` (what to do), src/i18n/late.ts. */
  id: string;
  pay: number;
  got: (s: Save, r?: RaceFacts) => boolean;
}

/**
 * What the first race and the first takedown pay (src/events.ts calls the takedown out on the road as it
 * happens). 3.7.2: a new player's first race ended 8th of 8 with nothing earned and nothing opened, and
 * most of them never came back for a second. These two pay whatever place they finish in -- the first one
 * buys the cheapest upgrade outright.
 */
export const DEBUT_PAY = 400;
export const FIRST_KO_PAY = 250;

export const ACHIEVEMENTS: readonly Achievement[] = [
  { id: 'debut', pay: DEBUT_PAY, got: (s) => s.races >= 1 },
  { id: 'firstKo', pay: FIRST_KO_PAY, got: (s) => s.life.kos >= 1 },
  { id: 'win', pay: 300, got: (s) => s.life.wins >= 1 },
  { id: 'promo', pay: 400, got: (s) => s.div >= 1 || s.tier >= 1 },
  { id: 'kos100', pay: 500, got: (s) => s.life.kos >= 100 },
  { id: 'paints', pay: 500, got: (s) => s.paint.owned.length >= 3 },
  { id: 'clean', pay: 500, got: (_, r) => !!r && r.place === 1 && r.falls === 0 },
  { id: 'near6', pay: 600, got: (_, r) => !!r && r.near >= 6 },
  { id: 'chain5', pay: 600, got: (_, r) => !!r && r.chain >= 5 },
  // 3.3.35: was 25 in one race. Over 1,528 bot races at three skill levels the best was 24 and the 99th
  // percentile 18-21 -- 25 never happened once, so the badge sat grey on the title card for every player.
  // 16 is the highest count every measured career reaches, weak ones included; 18 missed two careers in six.
  { id: 'koRace', pay: 800, got: (_, r) => !!r && r.kos >= 16 },
  { id: 'nemesis', pay: 800, got: (s) => s.feud.broken >= 1 },
  { id: 'champ', pay: 1500, got: (s) => s.titles >= 1 },
  { id: 'streak7', pay: 1500, got: (s) => s.streak.n >= 7 },
  // 3.3.35: was 1000 in all. A whole career ends at 507-831 knockdowns, so nobody could finish the list.
  // 500 lands in every one of 18 measured careers, at race 38-67 of 64-92: a late one, but a real one.
  { id: 'koLife', pay: 2000, got: (s) => s.life.kos >= 500 },
  { id: 'legend', pay: 3000, got: (s) => s.tier >= TIERS.length - 1 },
  { id: 'rides', pay: 3000, got: (s) => s.garage.owned.filter((v) => v < SEASON_RIDES).length >= SEASON_RIDES },
  { id: 'endless', pay: 5000, got: (s) => s.endless >= 1 },
];
export const ACH_IDS = ACHIEVEMENTS.map((a) => a.id);
/** S14: these and the tiered ones in src/ach2.ts (a lazy chunk), for the title's tile to count against. */
export const ACH_ALL = 40;

export interface Unlocked {
  id: string;
  pay: number;
}

/** Award (and pay) every achievement the save, and the race if there is one, now meets. */
export function unlock(save: Save, r?: RaceFacts): Unlocked[] {
  const out: Unlocked[] = [];
  for (const a of ACHIEVEMENTS) {
    if (save.ach.includes(a.id) || !a.got(save, r)) continue;
    save.ach.push(a.id);
    save.cash += a.pay;
    out.push({ id: a.id, pay: a.pay });
  }
  return out;
}

/** Count a finished race in the lifetime totals, then award what it earned. */
export function afterRace(save: Save, r: RaceFacts): Unlocked[] {
  save.life.kos += r.kos;
  if (r.place === 1) save.life.wins++;
  return unlock(save, r);
}
