// What a player's numbers are worth on the road (G02, docs/养成系统方案.md §6.1): the bot rides a batch of
// races in one licence class and season with a given block. G00 tunes src/sim/classes.ts with it.
//
//   npx tsx scripts/grow/probe.ts --cls 3 --tier 1 --attack 1.1
//   npx tsx scripts/grow/probe.ts --cls 0 --sweep attack
//
//   --races 60    seeds, spread over the five divisions   --cls 0..6   --tier 0..2   --skill 0..1
//   --attack 1 --defence 1    times the field's own in that class and season (1: level with it)
//   --lab 1       share of the class's top speed the lab has bought
//   --up -1       upgrade level of all three; -1: what a career owns at that rung
//   --vehicle -1  the ride; -1: the career's in class D, the fastest above it
//   --sweep attack|defence|lab    one line a step instead of a single batch

import { pathToFileURL } from 'node:url';
import { botInput } from '../../src/sim/bot';
import { capped, PLAIN, through } from '../../src/sim/build';
import { CLASSES, LAB_TOP } from '../../src/sim/classes';
import { TICK_HZ } from '../../src/sim/config';
import { careerGear, DIVISIONS, VEHICLES } from '../../src/sim/ladder';
import { World } from '../../src/sim/world';

export interface Setup {
  races: number;
  cls: number;
  tier: number;
  skill: number;
  attack: number;
  defence: number;
  lab: number;
  up: number;
  vehicle: number;
}

export const LEVEL: Setup = {
  races: 60,
  cls: 0,
  tier: 0,
  skill: 1,
  attack: 1,
  defence: 1,
  lab: 1,
  up: -1,
  vehicle: -1,
};

/** Means per race. `hits`: blows of the player's that landed; `downs`: times a blow knocked the player off. */
export interface Result {
  place: number;
  wins: number;
  hits: number;
  kos: number;
  took: number;
  downs: number;
  crashes: number;
  time: number;
}

const FASTEST = VEHICLES.reduce((a, v, i) => (v.top > VEHICLES[a].top ? i : a), 0);

export function probe(s: Setup): Result {
  const sum: Result = { place: 0, wins: 0, hits: 0, kos: 0, took: 0, downs: 0, crashes: 0, time: 0 };
  const foe = CLASSES[s.cls].foe[s.tier];
  const build = capped(
    {
      ...PLAIN,
      dealt: Math.round(foe * s.attack),
      taken: through(foe * s.defence),
      top: Math.round(LAB_TOP[s.cls] * s.lab),
    },
    s.cls,
  );
  for (let seed = 1; seed <= s.races; seed++) {
    const div = seed % DIVISIONS.length;
    const gear = careerGear(div, s.tier);
    const w = new World({
      seed,
      div,
      tier: s.tier,
      cls: s.cls,
      build,
      upgrades: s.up < 0 ? gear.up : { top: s.up, steer: s.up, hp: s.up },
      vehicle: s.vehicle >= 0 ? s.vehicle : s.cls ? FASTEST : gear.vehicle,
    });
    while (!w.over && w.tick < 400 * TICK_HZ) {
      botInput(w, s.skill, true);
      w.step();
      for (const e of w.events) {
        if (e.type !== 'hit') continue;
        if (e.from === 0) {
          sum.hits++;
          if (e.ko) sum.kos++;
        } else if (e.to === 0) {
          sum.took++;
          if (e.ko) sum.downs++;
        }
      }
      w.events.length = 0;
    }
    sum.place += w.player.place;
    if (w.player.place === 1) sum.wins++;
    sum.crashes += w.crashes;
    sum.time += w.tick / TICK_HZ;
  }
  for (const k of Object.keys(sum) as (keyof Result)[]) sum[k] /= s.races;
  return sum;
}

export const line = (r: Result): string =>
  `place ${r.place.toFixed(2)}  wins ${(r.wins * 100).toFixed(0)}%  hits ${r.hits.toFixed(1)}  KOs ${r.kos.toFixed(2)} (${(r.hits / r.kos).toFixed(2)} blows each)  took ${r.took.toFixed(1)}  knocked off ${r.downs.toFixed(2)}  crashes ${r.crashes.toFixed(2)}  ${r.time.toFixed(0)} s`;

function main(argv: string[]): void {
  const s: Setup = { ...LEVEL };
  let sweep = '';
  for (let i = 0; i < argv.length; i += 2) {
    const k = argv[i].slice(2);
    if (k === 'sweep' && ['attack', 'defence', 'lab'].includes(argv[i + 1])) sweep = argv[i + 1];
    else if (k in s && Number.isFinite(Number(argv[i + 1]))) s[k as keyof Setup] = Number(argv[i + 1]);
    else throw new Error(`unknown: ${argv[i]} ${argv[i + 1]}`);
  }
  console.log(
    `class ${s.cls}, season ${s.tier}, ${s.races} races, rivals x${CLASSES[s.cls].foe[s.tier] / 1000}, skill ${s.skill}`,
  );
  if (!sweep) return console.log(line(probe(s)));
  const steps = sweep === 'lab' ? [0, 0.25, 0.5, 0.75, 1] : [0.7, 0.8, 0.9, 0.95, 1, 1.05, 1.1, 1.2, 1.3, 1.5];
  for (const x of steps) console.log(`${sweep} ${x.toFixed(2)}  ${line(probe({ ...s, [sweep]: x }))}`);
}

if (import.meta.url === pathToFileURL(process.argv[1] ?? '').href) main(process.argv.slice(2));
