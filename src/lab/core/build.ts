// G03: what the lab puts into a race of the career. The departments' numbers are added up in registry order,
// turned into the sim's block (src/sim/build.ts) and capped. Chunk `lab`; src/raceOpts.ts asks through `labHook`.
//
// The same race for everybody -- the daily, the event board, online, and the free races, whose roads friends
// dare each other on -- never asks, so it takes nothing (docs/养成系统方案.md §4.3).

import type { Save } from '../../meta';
import { LAB_FROM, type LabBlock } from '../../raceOpts';
import { capped, PLAIN, through, type Build } from '../../sim/build';
import { CLASSES } from '../../sim/classes';
import type { Perk } from '../../sim/ladder';
import type { Add } from './dept';
import { classOf } from './price';
import type { Lab } from './run';
import { coreOf } from './state';

const NUMBERS = [
  'attack',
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
const KNACKS = Object.keys(PLAIN.knack) as Perk[];

/** Everything the departments add, summed. */
export type Total = Record<Key, number> & {
  knack: Record<Perk, number>;
  perk2: Perk | null;
};

const num = (n: number | undefined): number => (Number.isFinite(n) ? (n as number) : 0);

export function total(adds: readonly Add[]): Total {
  const t = { knack: {}, perk2: null } as Total;
  for (const k of NUMBERS) t[k] = adds.reduce((n, a) => n + num(a[k]), 0);
  for (const k of KNACKS) t.knack[k] = adds.reduce((n, a) => n + num(a.knack?.[k]), 0);
  for (const a of adds) if (a.perk2) t.perk2 = a.perk2;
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

/** The sum as the sim's block, for a race against rivals of `foe`. */
export function toBuild(t: Total, cls: number, foe: number): Build {
  const plus = (n: number) => 1000 + Math.round(n);
  const knack = { ...PLAIN.knack };
  for (const k of KNACKS) knack[k] = plus(t.knack[k]);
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
 * The licence class the career races in, as the race is to know it. Undefined until a department that raises
 * the player's power is built: the later seasons of class D are only harder (x1.13, x1.27) once there is
 * something to meet them with (research, G07), and the classes above come with the licence hall (G10).
 * Undefined too for the first races of a career that is older than the lab: see `SETTLING`.
 */
export function raceClass(lab: Lab, save: Save): number | undefined {
  const { played } = coreOf(save);
  if (played >= LAB_FROM && save.races - played < SETTLING) return undefined;
  if (lab.shell('licence')) return classOf(save);
  return lab.shell('research') ? 0 : undefined;
}

/** What the next career race at season `tier` is given, or null: a race without the lab. */
export function blockOf(lab: Lab, save: Save, tier: number, now: number): LabBlock | null {
  // some rules are not in: neither the player's numbers nor the harder rivals, rather than half of either
  if (save.races < LAB_FROM || !lab.any || !lab.whole) return null;
  const cls = raceClass(lab, save);
  const adds = lab.adds(save, now).map((a) => a.add);
  if (cls === undefined && !adds.length) return null;
  return {
    build: toBuild(total(adds), cls ?? 0, foeOf(cls, tier)),
    ...(cls === undefined ? {} : { cls }),
  };
}
