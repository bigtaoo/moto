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
//   --div -1      the division; -1: all five in turn   --from 0  seeds start after this one
//   --accel --steer --push --chain --bowl --knack 1    times plain, held to CAPS
//   --perk2 -1    a second knack, by its place in PERKS
//   --upTop --upSteer --upHp -1   one upgrade on its own; -1: as --up says
//   --sweep attack|defence|lab    one line a step instead of a single batch
//
// scripts/grow/measure.ts runs it a few hundred times over and keeps the answers in probe.tsv.

import '../../src/sim/classParts'; // the class rules, which come with the lab (classSlot.ts)
import { pathToFileURL } from 'node:url';
import { botInput } from '../../src/sim/bot';
import { capped, PLAIN, through } from '../../src/sim/build';
import { CLASSES, LAB_TOP } from '../../src/sim/classes';
import { TICK_HZ } from '../../src/sim/config';
import { stuntPay } from '../../src/sim/flair';
import { careerGear, DIVISIONS, type Perk, VEHICLES } from '../../src/sim/ladder';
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
  div: number;
  from: number;
  accel: number;
  steer: number;
  push: number;
  chain: number;
  bowl: number;
  knack: number;
  perk2: number;
  upTop: number;
  upSteer: number;
  upHp: number;
}

export const PERKS: readonly Perk[] = ['magnet', 'two', 'swivel', 'grip', 'rocket', 'heavy'];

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
  div: -1,
  from: 0,
  accel: 1,
  steer: 1,
  push: 1,
  chain: 1,
  bowl: 1,
  knack: 1,
  perk2: -1,
  upTop: -1,
  upSteer: -1,
  upHp: -1,
};

/**
 * Means per race. `hits`: blows of the player's that landed; `downs`: times a blow knocked the player off;
 * `top3`: share of races on the podium; `near`, `shoves`: near misses, riders pushed into traffic; `show`: cash
 * for near misses, chains and stunts.
 */
export interface Result {
  place: number;
  wins: number;
  top3: number;
  hits: number;
  kos: number;
  took: number;
  downs: number;
  crashes: number;
  near: number;
  shoves: number;
  show: number;
  time: number;
}

const FASTEST = VEHICLES.reduce((a, v, i) => (!v.cls && v.top > VEHICLES[a].top ? i : a), 0);

export function probe(s: Setup): Result {
  const sum: Result = {
    place: 0,
    wins: 0,
    top3: 0,
    hits: 0,
    kos: 0,
    took: 0,
    downs: 0,
    crashes: 0,
    near: 0,
    shoves: 0,
    show: 0,
    time: 0,
  };
  const k = (x: number) => Math.round(x * 1000);
  const foe = CLASSES[s.cls].foe[s.tier];
  const build = capped(
    {
      ...PLAIN,
      dealt: Math.round(foe * s.attack),
      taken: through(foe * s.defence),
      top: Math.round(LAB_TOP[s.cls] * s.lab),
      accel: k(s.accel),
      steer: k(s.steer),
      push: k(s.push),
      chain: k(s.chain),
      bowl: k(s.bowl),
      knack: {
        magnet: k(s.knack),
        two: k(s.knack),
        swivel: k(s.knack),
        grip: k(s.knack),
        rocket: k(s.knack),
        heavy: k(s.knack),
      },
      perk2: PERKS[s.perk2] ?? null,
    },
    s.cls,
  );
  for (let seed = s.from + 1; seed <= s.from + s.races; seed++) {
    const div = s.div < 0 ? seed % DIVISIONS.length : s.div;
    const gear = careerGear(div, s.tier);
    const up = s.up < 0 ? { ...gear.up } : { top: s.up, steer: s.up, hp: s.up };
    if (s.upTop >= 0) up.top = s.upTop;
    if (s.upSteer >= 0) up.steer = s.upSteer;
    if (s.upHp >= 0) up.hp = s.upHp;
    const w = new World({
      seed,
      div,
      tier: s.tier,
      cls: s.cls,
      build,
      upgrades: up,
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
    if (w.player.place <= 3) sum.top3++;
    sum.crashes += w.crashes;
    sum.near += w.flair.near;
    sum.shoves += w.shoves;
    sum.show += w.flair.nearPay + w.flair.chainPay + stuntPay(w.flair);
    sum.time += w.tick / TICK_HZ;
  }
  for (const key of Object.keys(sum) as (keyof Result)[]) sum[key] /= s.races;
  return sum;
}

export const line = (r: Result): string =>
  `place ${r.place.toFixed(2)}  wins ${(r.wins * 100).toFixed(0)}%  podium ${(r.top3 * 100).toFixed(0)}%  hits ${r.hits.toFixed(1)}  KOs ${r.kos.toFixed(2)} (${(r.hits / r.kos).toFixed(2)} blows each)  took ${r.took.toFixed(1)}  knocked off ${r.downs.toFixed(2)}  crashes ${r.crashes.toFixed(2)}  ${r.time.toFixed(0)} s`;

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
