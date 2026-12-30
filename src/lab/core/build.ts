// G03: what the lab puts into a race of the career. The departments' numbers are added up in registry order,
// turned into the sim's block (src/sim/build.ts) and capped. Chunk `lab`; src/raceOpts.ts asks through `labHook`.
//
// The same race for everybody -- the daily, the event board, online, and the free races, whose roads friends
// dare each other on -- never asks, so it takes nothing (docs/养成系统方案.md §4.3).

import { gameNow } from '../../clock';
import type { Save } from '../../meta';
import { OLD_FROM } from '../../opens';
import { LAB_FROM, type LabBlock, type RaceIn } from '../../raceOpts';
import { sitting } from '../../rebirthRule';
import { capped, type Knacks, PLAIN, RIDE_PERKS, through, type Build } from '../../sim/build';
import { CLASSES } from '../../sim/classes';
import '../../sim/classParts'; // the class's rules, for the slot every race looks in (src/sim/classSlot.ts)
import type { OldPerk, Perk } from '../../sim/ladder';
import type { RidePerk } from '../../sim/rides';
import type { Adds, ArmAdds } from './dept';
import { classOf, TOP_CLASS } from './price';
import type { Lab } from './run';
import { ENDLESS, hard, MET } from '../licence/numbers';
import { coreOf } from './state';

const NUMBERS = [
  'attack',
  'packed',
  'defence',
  'wingAttack',
  'wingDefence',
  'top',
  'accel',
  'steer',
  'push',
  'chain',
  'bowl',
  'cash',
  'data',
  'idle',
  'boxCards',
] as const;
type Key = (typeof NUMBERS)[number];
const KNACKS = Object.keys(PLAIN.knack) as OldPerk[];

/** Everything the departments add, summed. */
export type Total = Record<Key, number> & {
  /** The licence classes' rides' (G17) only when something adds to them. */
  knack: Record<OldPerk, number> & Partial<Record<RidePerk, number>>;
  perk2: Perk | null;
  arms?: ArmAdds;
  mate?: number;
};

const num = (n: number | undefined): number => (Number.isFinite(n) ? (n as number) : 0);

export function total(adds: readonly Adds[]): Total {
  const t = { knack: {}, perk2: null } as Total;
  for (const k of NUMBERS) t[k] = adds.reduce((n, a) => n + num(a[k]), 0);
  for (const k of KNACKS) t.knack[k] = adds.reduce((n, a) => n + num(a.knack?.[k]), 0);
  for (const a of adds) {
    if (a.perk2) t.perk2 = a.perk2;
    if (a.mate) t.mate = a.mate;
    if (a.arms) t.arms = { ...t.arms, ...a.arms };
    for (const k of RIDE_PERKS) if (a.knack?.[k]) t.knack[k] = (t.knack[k] ?? 0) + num(a.knack[k]);
  }
  return t;
}

/** What a class's rivals hit with and stand up to in a season; 1000 in a race without a class. */
export const foeOf = (cls: number | undefined, tier: number): number =>
  cls === undefined ? 1000 : CLASSES[cls].foe[Math.min(2, Math.max(0, tier))];

/** The least and the most of the rivals' own a fighter is ever worth in a race. */
const LEAST = 0.15;
const MOST = 12;

/**
 * An attack or a defence as the race feels it, against rivals of `foe`. Level with them it is itself; above and
 * below it runs away as the fifth power, so a fifth short is a third of a blow and a fifth over is two and a
 * half. Straight, the ratio was next to nothing on the road: at seven tenths of the rivals' power the bot was
 * still on the podium every other race (G00), and nothing the lab sells could be felt.
 */
export function felt(mine: number, foe: number): number {
  return Math.max(1, Math.round(foe * steep(mine / foe)));
}

export const steep = (r: number): number => Math.min(MOST, Math.max(LEAST, r * r * r * r * r));

/** The weapons with stars as the race takes them (G17): what a blow with each is worth, the player's attack in it. */
function toArms(arms: ArmAdds, attack: number, foe: number): Build['arms'] {
  const out: NonNullable<Build['arms']> = {};
  for (const k of Object.keys(arms) as (keyof ArmAdds)[]) {
    const a = arms[k];
    if (a) out[k] = { dealt: felt(1000 + attack + a.attack, foe), fx: a.fx };
  }
  return out;
}

/** The sum as the sim's block, for a race against rivals of `foe`. */
export function toBuild(t: Total, cls: number, foe: number): Build {
  const plus = (n: number) => 1000 + Math.round(n);
  const knack: Knacks = { ...PLAIN.knack };
  for (const k of KNACKS) knack[k] = plus(t.knack[k]);
  for (const k of RIDE_PERKS) if (t.knack[k]) knack[k] = plus(t.knack[k] ?? 0);
  return capped(
    {
      dealt: felt(1000 + t.attack, foe),
      taken: through(felt(1000 + t.defence, foe)),
      top: Math.round(t.top),
      accel: plus(t.accel),
      steer: plus(t.steer),
      push: plus(t.push),
      chain: plus(t.chain),
      bowl: plus(t.bowl),
      wing: {
        dealt: felt(1000 + t.wingAttack, foe),
        taken: through(felt(1000 + t.wingDefence, foe)),
      },
      knack,
      perk2: t.perk2,
      ...(t.arms ? { arms: toArms(t.arms, t.attack, foe) } : null),
    },
    cls,
  );
}

/**
 * R10: races a career begun before the lab still meets the old rivals in. The season's harder ones at once, with
 * nothing bought against them yet, took the bot from the podium in 68 races of a hundred to 28 (legend season):
 * the update that brings a present would have been the day the game stopped being winnable.
 */
export const SETTLING = 12;

/**
 * §3.3.207: and the races the new rivals take to grow to their full strength after those. In one step it was the
 * same cliff twelve races later: the race the present ran out was the race the game stopped being winnable.
 */
export const EASING = 24;

/**
 * The licence class the career races in, as the race is to know it. Undefined until a department that raises
 * the player's power is built: the later seasons of class D are only harder (x1.13, x1.27) once there is
 * something to meet them with (research, G07), and the classes above come with the licence hall (G10).
 * Undefined too for the first races of a career that is older than the lab: see `SETTLING`. The exam is ridden
 * in the class the licence says, whatever else holds.
 */
export function raceClass(lab: Lab, save: Save): number | undefined {
  const { played } = coreOf(save);
  if (sitting(save)) return classOf(save);
  if (played >= OLD_FROM && save.races - played < SETTLING) return undefined;
  if (lab.shell('licence')) return heldBack(save) ? metClass(lab, save) : classOf(save);
  return lab.shell('research') ? 0 : undefined;
}

/**
 * G10: a career rebuilt before the licences existed is class C or higher the day they come, with none of the
 * power its rivals now have. It is paid by its class, and until it has passed an exam of its own it meets the
 * highest class its power is up to.
 */
export const heldBack = (save: Save): boolean =>
  save.reborn > 0 && (save.lab.licence as { earned?: unknown } | undefined)?.earned !== save.reborn;

/** `metClass` is adding the player up. A department that asks for the class on the way (the crew's wingman is
 *  measured by it) gets the licence's own: what it adds by that is no part of the player's power. */
let asking = false;

/** What a career held back is measured by: its attack and defence alone, not what `power` shows on top. */
export function bare(lab: Lab, save: Save): number {
  const was = asking;
  asking = true;
  try {
    const t = total(lab.adds(save, gameNow()).map((a) => a.add));
    return Math.sqrt((1000 + t.attack) * (1000 + t.defence));
  } finally {
    asking = was;
  }
}

/** What a career held back must come to for the rivals of class `cls`: a share of what they are really worth
 *  (§3.3.207: by the table alone, buying the last bit was a step up to rivals half as strong again). */
export const metAt = (save: Save, cls: number): number => MET * full(save, cls, save.tier);

/** The class a career held back rides in: undefined, the rivals it always had, while it is not up to class D's. */
function metClass(lab: Lab, save: Save): number | undefined {
  if (asking) return classOf(save);
  const mine = bare(lab, save);
  for (let cls = classOf(save); cls >= 0; cls--) if (mine >= metAt(save, cls)) return cls;
  return undefined;
}

/** What the endless levels past the last class's title multiply its rivals by. */
export const climb = (save: Save, cls: number, tier: number): number =>
  cls === TOP_CLASS && tier === save.tier ? ENDLESS ** save.endless : 1;

/** What the rivals of a class are worth at last. The sim's own table is the start of it: the classes above D are
 *  harder than it (`HARD`), and so is every endless level. */
const full = (save: Save, cls: number, tier: number): number =>
  foeOf(cls, tier) * hard(cls, tier) * climb(save, cls, tier);

/** How much of that a career older than the lab meets yet: 1, but for the `EASING` races after `SETTLING`, each of
 *  which makes them stronger by the same part. */
export function eased(save: Save, cls: number, tier: number): number {
  const { played } = coreOf(save);
  const n = Math.max(0, save.races - played - SETTLING) + 1;
  if (played < OLD_FROM || n >= EASING) return 1;
  return (full(save, cls, tier) / 1000) ** (n / EASING - 1);
}

/** What the rivals of the next career race are worth. The examiner is the next class's first season as the table
 *  has it. */
export function foeNow(save: Save, cls: number | undefined, tier: number): number {
  if (sitting(save)) return foeOf(classOf(save) + 1, 0);
  return cls === undefined ? 1000 : full(save, cls, tier) * eased(save, cls, tier);
}

/** The player's numbers against rivals `k` times as strong as those the sim will put on the road. */
const against = (t: Total, k: number): Total => {
  const cut = (n: number) => (1000 + n) / k - 1000;
  // a weapon's own share is added to an attack already cut, and has to be cut with it (§3.3.207)
  const arms: ArmAdds = {};
  for (const [kind, a] of Object.entries(t.arms ?? {})) arms[kind as keyof ArmAdds] = { ...a, attack: a.attack / k };
  return {
    ...t,
    ...(t.arms ? { arms } : null),
    attack: cut(t.attack),
    defence: cut(t.defence),
    wingAttack: cut(t.wingAttack),
    wingDefence: cut(t.wingDefence),
  };
};

/** What the next career race at season `tier` is given, or null: a race without the lab. */
export function blockOf(lab: Lab, save: Save, tier: number, now: number, race?: RaceIn): LabBlock | null {
  // some rules are not in: neither the player's numbers nor the harder rivals, rather than half of either
  if (save.races < LAB_FROM || !lab.any || !lab.whole) return null;
  const cls = raceClass(lab, save);
  const adds = lab.adds(save, now, race).map((a) => a.add);
  if (cls === undefined && !adds.length) return null;
  const foe = foeOf(cls, tier);
  const sum = total(adds);
  return {
    build: toBuild(against(sum, foeNow(save, cls, tier) / foe), cls ?? 0, foe),
    ...(cls === undefined ? {} : { cls }),
    ...(cls ? { arms: cls } : {}), // the class's weapons on the road (G17)
    ...(sum.mate ? { mate: sum.mate } : {}), // the sim reads it when he is hired
  };
}
