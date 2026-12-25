// X04: what a dollar staked on a free race brings back, by what the player rides it in. The bot rides every stage of
// the career in one garage after another, in the race src/raceOpts.ts makes of a free one: nothing of the lab's, no
// boss, no mutator, no weapon. The odds are the game's own (src/free.ts `freeOdds`), of a career that stands at the
// stage. Races of one stage are the same seeds in every garage.
//
//   npx tsx scripts/free-odds.ts [--races 60] [--skill 0.8] [--gear just,first,...] [--plus 0] [--jobs 5] [--raw]
//
//   just   what the stage asks: the newest ride open there and the season's upgrades (`careerGear`)
//   first  the first ride, with every upgrade the season sells
//   motor  the first ride, with the engine alone
//   bare   the ride the stage asks for, with nothing bought
//   soft   the same with its engine, and neither steering nor toughness
//   slow   the same with steering and toughness, and no engine
//   last   the career's last ride, with everything
//   stiff  what the stage asks, less the steering's upgrades
//   frail  what the stage asks, less the toughness'
//   worn   what the stage asks, dented to a wreck

import { fork } from 'node:child_process';
import { fileURLToPath } from 'node:url';
import { FREE_BACK, freeOdds } from '../src/free';
import { parseSave, type Save } from '../src/meta';
import { raceOpts } from '../src/raceOpts';
import { botInput } from '../src/sim/bot';
import { TICK_HZ } from '../src/sim/config';
import * as L from '../src/sim/ladder';
import { World } from '../src/sim/world';

const GEARS = ['just', 'first', 'motor', 'bare', 'soft', 'slow', 'last', 'stiff', 'frail', 'worn'] as const;
type Gear = (typeof GEARS)[number];

/** A career that stands at a stage, in a garage. */
export function garage(div: number, tier: number, gear: Gear, plus = 0): Save {
  const s = parseSave(null);
  Object.assign(s, { div, tier, reach: div, endless: plus, cash: 100_000, races: 40 });
  const asks = L.careerGear(div, tier);
  const cap = L.UPGRADE_CAP[tier];
  const none = { top: 0, steer: 0, hp: 0 };
  const [cur, up] = {
    just: [asks.vehicle, asks.up],
    first: [0, cap],
    motor: [0, { ...none, top: cap.top }],
    bare: [asks.vehicle, none],
    soft: [asks.vehicle, { ...none, top: asks.up.top }],
    slow: [asks.vehicle, { ...asks.up, top: 0 }],
    last: [L.SEASON_RIDES - 1, L.UPGRADE_MAX],
    stiff: [asks.vehicle, { ...asks.up, steer: 0 }],
    frail: [asks.vehicle, { ...asks.up, hp: 0 }],
    worn: [asks.vehicle, asks.up],
  }[gear] as [number, typeof none];
  s.garage = { cur, owned: [0, cur] };
  s.up = { ...up };
  if (gear === 'worn') s.wear = 1;
  return s;
}

interface Job {
  div: number;
  tier: number;
  gear: Gear;
  plus: number;
  races: number;
  skill: number;
}

/** Firsts, seconds and thirds. */
function ride(j: Job): number[] {
  const save = garage(j.div, j.tier, j.gear, j.plus);
  const got = [0, 0, 0];
  for (let n = 1; n <= j.races; n++) {
    const w = new World(raceOpts(save, { chase: false, free: { div: j.div, tier: j.tier, stake: 0 }, n }));
    while (!w.over && w.tick < 400 * TICK_HZ) {
      botInput(w, j.skill, true);
      w.step();
      w.events.length = 0;
    }
    if (w.player.place <= 3) got[w.player.place - 1]++;
  }
  return got;
}

async function main(argv: string[]): Promise<void> {
  const at = (k: string, or: string) => (argv.includes(k) ? argv[argv.indexOf(k) + 1] : or);
  const [races, skill, plus, most] = [
    at('--races', '60'),
    at('--skill', '0.8'),
    at('--plus', '0'),
    at('--jobs', '5'),
  ].map(Number);
  const gears = at('--gear', GEARS.join()).split(',') as Gear[];
  const tiers = plus ? [2] : [0, 1, 2];
  const jobs: Job[] = gears.flatMap((gear) =>
    tiers.flatMap((tier) => L.DIVISIONS.map((_, div) => ({ div, tier, gear, plus, races, skill }))),
  );
  const got: number[][] = [];
  let next = 0;
  await Promise.all(
    Array.from(
      { length: Math.min(most, jobs.length) },
      () =>
        new Promise<void>((resolve, reject) => {
          const kid = fork(fileURLToPath(import.meta.url), ['--kid'], { execArgv: process.execArgv });
          const give = () => (next < jobs.length ? kid.send({ i: next, j: jobs[next++] }) : kid.disconnect());
          kid.on('message', ({ i, r }: { i: number; r: number[] }) => {
            got[i] = r;
            give();
          });
          kid.on('exit', (code) => (code ? reject(new Error(`free-odds worker: ${code}`)) : resolve()));
          give();
        }),
    ),
  );
  console.log(`skill ${skill}, ${races} races a cell${plus ? `, +${plus}` : ''}`);
  for (const gear of gears) {
    const mine = jobs.map((j, i) => ({ j, r: got[i] })).filter(({ j }) => j.gear === gear);
    const back = mine.map(({ j, r }) => {
      const save = garage(j.div, j.tier, gear, plus);
      return (freeOdds(save, j) * r.reduce((n, k, p) => n + k * FREE_BACK[p], 0)) / races;
    });
    const line = (v: number[]) => v.map((x) => x.toFixed(2)).join(' ');
    const mean = back.reduce((a, b) => a + b, 0) / back.length;
    console.log(`${gear.padEnd(5)} mean ${mean.toFixed(2)}  most ${Math.max(...back).toFixed(2)}  | ${line(back)}`);
    if (argv.includes('--raw'))
      for (const { j, r } of mine)
        console.log(
          `  ${j.tier}/${j.div}  1st ${r[0]} 2nd ${r[1]} 3rd ${r[2]}  odds ${freeOdds(garage(j.div, j.tier, gear, plus), j).toFixed(3)}`,
        );
  }
}

if (process.argv.includes('--kid'))
  process.on('message', ({ i, j }: { i: number; j: Job }) => process.send?.({ i, r: ride(j) }));
else await main(process.argv.slice(2));
