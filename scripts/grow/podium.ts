// How often the bot is on the podium in each season of the classes above D (§3.3.214), against the rivals the game
// really puts there: `HARD` (src/lab/licence/numbers.ts) and the fifth power (src/lab/core/build.ts `felt`) both in.
//
//   npx tsx scripts/grow/podium.ts [--at rec|real|bare] [--hard now|old] [--times 1] [--races 400]
//                                  [--cls 1,2] [--skill 0.8] [--jobs 10]
//
//   --at rec    at the recommended power, in a race as the career builds it: the cup's four races in turn, the boss
//               (or two) in the last, the class's weapons and mutators (src/raceOpts.ts)
//   --at real   the same race, with the attack, defence and top speed the growth simulator's players have there
//   --at bare   at the recommended power, with none of that: how §3.3.191 measured
//   --hard old  the rows of §3.3.191, before §3.3.212 took them down
//   --times     so many times that power
//
// All 18 cells, 400 races each, take about two minutes on ten workers.

import '../../src/sim/classParts'; // the class rules, which come with the lab (classSlot.ts)
import { fork } from 'node:child_process';
import { fileURLToPath } from 'node:url';
import { CUP_RACES } from '../../src/cup';
import { felt } from '../../src/lab/core/build';
import { recommended } from '../../src/lab/core/power';
import { HARD } from '../../src/lab/licence/numbers';
import { botInput } from '../../src/sim/bot';
import { capped, PLAIN, through } from '../../src/sim/build';
import { CLASSES, LAB_TOP } from '../../src/sim/classes';
import { TICK_HZ } from '../../src/sim/config';
import { MUTATOR, standing, weeklyMutator } from '../../src/sim/fun';
import { careerGear, DIVISIONS, VEHICLES } from '../../src/sim/ladder';
import { CLASS_RULES } from '../../src/sim/roads';
import type { WorldOpts } from '../../src/sim/types';
import { World } from '../../src/sim/world';
import { DEPTS } from './depts';
import { player } from './lives';
import { CLASS_NAMES, PER_HOUR } from './model';
import { Outcomes } from './outcome';
import { play } from './play';

/** The rivals of §3.3.191, C to Legend. */
const OLD: typeof HARD = [
  [1, 1, 1],
  [1.45, 1.3, 1.25],
  [1.15, 1.07, 1.03],
  [1.25, 1.2, 1.15],
  [1.25, 1.2, 1.15],
  [1.25, 1.2, 1.15],
  [1.15, 1.08, 1.05],
];
const TIERS = [0, 1, 2];
/** Races in one parcel for a worker: every division, cup race and week's mutator comes up evenly in it. */
const PARCEL = 100;
const FAST = VEHICLES.reduce((best, v, i) => (!v.cls && v.top > VEHICLES[best].top ? i : best), 0);
const WEEK = 7 * 86_400_000;

interface Cell {
  cls: number;
  tier: number;
  /** Attack and defence, 1000 a career without the lab; top speed as the lab counts it, mm/s. */
  atk: number;
  def: number;
  top: number;
}
interface Parcel extends Cell {
  hard: number;
  skill: number;
  bare: boolean;
  from: number;
}
interface Sum {
  top3: number;
  wins: number;
  falls: number;
}

/** What makes race `seed` one of the career's, as src/raceOpts.ts `raceOpts` and `classTwists` do. */
function career(cls: number, seed: number): Partial<WorldOpts> {
  const race = seed % CUP_RACES;
  const now = Math.floor(seed / 20) * WEEK;
  const last = race === CUP_RACES - 1;
  const { two, twist } = CLASS_RULES[cls];
  return {
    arms: cls,
    boss: last,
    ...(two && last ? { twin: true } : null),
    mutator: twist ? standing(race, now, false) : race === MUTATOR.race ? weeklyMutator(now) : undefined,
  };
}

function ride(p: Parcel): Sum {
  const { cls, tier } = p;
  const foe = CLASSES[cls].foe[tier];
  const build = capped(
    {
      ...PLAIN,
      dealt: felt(p.atk / p.hard, foe),
      taken: through(felt(p.def / p.hard, foe)),
      top: Math.round(p.top),
    },
    cls,
  );
  const sum = { top3: 0, wins: 0, falls: 0 };
  for (let seed = p.from; seed < p.from + PARCEL; seed++) {
    const div = seed % DIVISIONS.length;
    const w = new World({
      seed: seed + 5000,
      div,
      tier,
      cls,
      build,
      upgrades: { ...careerGear(div, tier).up },
      vehicle: FAST,
      ...(p.bare ? null : career(cls, seed)),
    });
    while (!w.over && w.tick < 400 * TICK_HZ) {
      botInput(w, p.skill, true);
      w.step();
      w.events.length = 0;
    }
    if (w.player.place <= 3) sum.top3++;
    if (w.player.place === 1) sum.wins++;
    sum.falls += w.crashes;
  }
  return sum;
}

/** The mean attack, defence and top speed of the simulator's eight lives over the cup races they ride in a cell. */
function reached(classes: number[]): Cell[] {
  const who = player(150 * PER_HOUR);
  const every = Array.from({ length: who.races + 1 }, (_, i) => i);
  const has = new Set(DEPTS.map((d) => d.dir));
  const outcomes = new Outcomes();
  const lives = Array.from({ length: 8 }, (_, i) => play(who, has, 1 + i, outcomes, every));
  const cells = classes.flatMap((cls) => TIERS.map((tier) => ({ cls, tier, atk: 0, def: 0, top: 0, n: 0 })));
  for (const s of lives) {
    let i = 0;
    for (const e of s.book.log) {
      // as the player stood before the race: the last whole race noted
      while (i < s.book.shots.length - 1 && s.book.shots[i + 1].at < e.at) i++;
      const shot = s.book.shots[i];
      const c = e.kind === 'main' && !shot.plus && cells.find((x) => x.cls === shot.cls && x.tier === shot.tier);
      if (!c) continue;
      c.atk += 1000 * (1 + shot.power.atk);
      c.def += 1000 * (1 + shot.power.def);
      c.top += Math.min(LAB_TOP[c.cls], 1000 * shot.power.top);
      c.n++;
    }
  }
  return cells.map(({ n, ...c }) => ({ ...c, atk: c.atk / n, def: c.def / n, top: c.top / n }));
}

async function main(argv: string[]): Promise<void> {
  const at = (k: string, or: string) => (argv.includes(k) ? argv[argv.indexOf(k) + 1] : or);
  const kind = at('--at', 'rec');
  const rows = at('--hard', 'now') === 'old' ? OLD : HARD;
  const [times, races, skill, jobs] = ['--times,1', '--races,400', '--skill,0.8', '--jobs,10'].map((x) => {
    const [k, or] = x.split(',');
    return Number(at(k, or));
  });
  const classes = at('--cls', '1,2,3,4,5,6').split(',').map(Number);
  if (!['rec', 'real', 'bare'].includes(kind) || !(times > 0) || races % PARCEL) throw new Error('see the head');
  const cells: Cell[] =
    kind === 'real'
      ? reached(classes)
      : classes.flatMap((cls) =>
          TIERS.map((tier) => ({ cls, tier, atk: recommended(cls, tier), def: recommended(cls, tier), top: 0 })),
        );
  const parcels = cells.flatMap((c, i) =>
    Array.from({ length: races / PARCEL }, (_, k) => {
      const hard = rows[c.cls][c.tier] / times;
      return { i, p: { ...c, hard, skill, bare: kind === 'bare', from: 1 + k * PARCEL } };
    }),
  );
  const sums = cells.map(() => ({ top3: 0, wins: 0, falls: 0 }));
  let next = 0;
  await Promise.all(
    Array.from(
      { length: Math.min(jobs, parcels.length) },
      () =>
        new Promise<void>((resolve, reject) => {
          const kid = fork(fileURLToPath(import.meta.url), ['--kid'], { execArgv: process.execArgv });
          const give = () => (next < parcels.length ? kid.send(parcels[next++]) : kid.disconnect());
          kid.on('message', ({ i, r }: { i: number; r: Sum }) => {
            for (const k of ['top3', 'wins', 'falls'] as const) sums[i][k] += r[k];
            give();
          });
          kid.on('exit', (code) => (code ? reject(new Error(`podium worker: ${code}`)) : resolve()));
          give();
        }),
    ),
  );
  console.log(`at ${kind}, rivals ${at('--hard', 'now')}, x${times}, skill ${skill}`);
  cells.forEach((c, i) => {
    const foe = CLASSES[c.cls].foe[c.tier];
    const hard = rows[c.cls][c.tier] / times;
    const share = sums[i].top3 / races;
    const off = 196 * Math.sqrt((share * (1 - share)) / races);
    const power = Math.sqrt(c.atk * c.def) / foe;
    const block = Math.sqrt(felt(c.atk / hard, foe) * felt(c.def / hard, foe)) / foe;
    console.log(
      `${CLASS_NAMES[c.cls]}${c.tier + 1}  power/table ${power.toFixed(2)}  HARD ${rows[c.cls][c.tier]}  ` +
        `over the road ${(power / hard).toFixed(3)}  in the race x${block.toFixed(2)}  top ${(c.top / LAB_TOP[c.cls]).toFixed(2)}  podium ` +
        `${(100 * share).toFixed(1)}% ±${off.toFixed(1)}  wins ${((100 * sums[i].wins) / races).toFixed(1)}%  ` +
        `falls ${(sums[i].falls / races).toFixed(1)}  n ${races}`,
    );
  });
}

if (process.argv.includes('--kid'))
  process.on('message', ({ i, p }: { i: number; p: Parcel }) => process.send?.({ i, r: ride(p) }));
else await main(process.argv.slice(2));
