// What each training tree does on the road (G16): the same hands on the same seeds with nothing trained, and with
// each of the three trees full. The card asks for the rider's to be the fastest, the fighter's to knock the most
// riders off, and the stunt rider's to bowl the most over with the tumbling body.
//
//   npx tsx scripts/grow/trainProbe.ts --races 300 --cls 2
//
//   --races 100   seeds, spread over the five divisions   --cls 0..6   --tier 0..2   --from 0  start after this seed
//   --crash 2     hands that ride into the traffic on purpose whenever that many riders are close behind
//
// Down, the hands do what a player does: lean the body at the nearest rider (the bot alone never does).

import '../../src/sim/classParts'; // the class rules, which come with the lab (classSlot.ts)
import { botInput } from '../../src/sim/bot';
import { CLASSES, LAB_TOP } from '../../src/sim/classes';
import { TICK_HZ } from '../../src/sim/config';
import { careerGear, DIVISIONS, VEHICLES } from '../../src/sim/ladder';
import { World } from '../../src/sim/world';
import type { Add } from '../../src/lab/core/dept';
import { toBuild, total } from '../../src/lab/core/build';
import { addOf, type Gain, LEVELS, payFor, SIZE, TREES, treeGain } from '../../src/lab/train/tree';
import { PRICE, PRIZE } from './model';
import { KO_BONUS, PRIZE as PLACES, SHOVE_BONUS } from '../../src/sim/config';

const arg = (k: string, d: number): number => {
  const i = process.argv.indexOf(`--${k}`);
  return i < 0 ? d : Number(process.argv[i + 1]);
};
const [races, cls, tier, from, crash] = [
  arg('races', 100),
  arg('cls', 2),
  arg('tier', 1),
  arg('from', 0),
  arg('crash', 0),
];

const FASTEST = VEHICLES.reduce((a, v, i) => (!v.cls && v.top > VEHICLES[a].top ? i : a), 0);
const COLS = ['time', 'place', 'won', 'kos', 'bowls', 'near', 'falls', 'cash', 'extra', 'data'] as const;
type Got = Record<(typeof COLS)[number], number>;

function hands(w: World, up: { t: number }): void {
  const p = w.player;
  botInput(w, 1, true);
  if (p.state === 'ride') {
    up.t++;
    if (!crash || up.t < 6 * TICK_HZ) return;
    const behind = w.riders.filter((r) => r !== p && r.state === 'ride' && p.z - r.z > 0 && p.z - r.z < 14);
    if (behind.length < crash) return;
    const car = w.cars.filter((c) => c.z - p.z > 4 && c.z - p.z < 40).sort((a, b) => a.z - b.z)[0];
    if (car) w.input.targetX = car.x;
    return;
  }
  up.t = 0;
  let near = 15;
  for (const r of w.riders) {
    const d = Math.abs(r.z + (r.speed - p.speed) * 0.4 - p.z);
    if (r === p || r.state !== 'ride' || d > near) continue;
    near = d;
    w.input.targetX = r.x;
  }
}

function ride(gain: Gain, seed: number): Got {
  const div = seed % DIVISIONS.length;
  const gear = careerGear(div, tier);
  const foe = CLASSES[cls].foe[tier];
  // level with the field, with two thirds of the speed the class allows, before any training
  const own: Add = { attack: foe - 1000, defence: foe - 1000, top: Math.round((LAB_TOP[cls] * 2) / 3) };
  const w = new World({
    seed,
    div,
    tier,
    cls,
    build: toBuild(total([own, addOf(gain)]), cls, foe),
    upgrades: { ...gear.up },
    vehicle: cls ? FASTEST : gear.vehicle,
  });
  const up = { t: 0 };
  let falls = 0;
  let was: string = 'ride';
  while (!w.over && w.tick < 400 * TICK_HZ) {
    hands(w, up);
    w.step();
    if (w.player.state !== was && was === 'ride') falls++;
    was = w.player.state;
    w.events.length = 0;
  }
  const first = PLACES[0] * DIVISIONS[div].prize * PRIZE[cls];
  const { near, bowls, taunts } = w.flair;
  const paid = payFor(gain, { near, ko: w.kos, fall: falls, stunt: bowls + taunts }, 1, 0);
  const extra = paid.cash * PRICE[cls];
  const place = w.player.place;
  const cash =
    ((PLACES[place - 1] ?? 0) * DIVISIONS[div].prize + w.kos * KO_BONUS + w.shoves * SHOVE_BONUS) * PRIZE[cls];
  return {
    time: w.tick / TICK_HZ,
    place,
    won: place === 1 ? 100 : 0,
    kos: w.kos,
    bowls,
    near,
    falls,
    cash: (100 * (cash + extra)) / first,
    extra: (100 * extra) / first,
    data: paid.data,
  };
}

const FULL = Array<number>(SIZE).fill(LEVELS);
const all = [
  { id: 'none', gain: {} as Gain },
  ...TREES.map((id) => ({ id: id as string, gain: treeGain(id, FULL) })),
].map((s) => ({
  ...s,
  got: Array.from({ length: races }, (_, i) => ride(s.gain, from + i + 1)),
}));
const mean = (xs: number[]): number => xs.reduce((a, x) => a + x, 0) / xs.length;
console.log(`class ${cls}, season ${tier}, ${races} seeds from ${from + 1}, crash ${crash}`);
for (const s of all)
  console.log(s.id.padEnd(6), COLS.map((k) => `${k} ${mean(s.got.map((g) => g[k])).toFixed(2)}`).join('  '));
/** How far `id` is ahead of each of the others in `k`, seed by seed, in standard errors. */
for (const [id, k, sign] of [
  ['ride', 'time', -1],
  ['fight', 'kos', 1],
  ['stunt', 'bowls', 1],
  ['stunt', 'cash', 1],
  ['stunt', 'place', -1],
] as const) {
  const mine = all.find((s) => s.id === id)?.got ?? [];
  const over = all
    .filter((s) => s.id !== id)
    .map((s) => {
      const d = mine.map((g, i) => sign * (g[k] - s.got[i][k]));
      const m = mean(d);
      const se = Math.sqrt(mean(d.map((x) => (x - m) ** 2)) / d.length);
      return `${s.id} ${(sign * m).toFixed(2)} (${(m / se).toFixed(1)} se)`;
    });
  console.log(`${id} ${k} against`, over.join(', '));
}
