// How often a tower floor is cleared at the power it asks for, and each of its stars earned: the bot climbs by the
// game's own floors and the game's own judge (src/lab/tower). G19's mark: every floor is cleared by some of the runs.
//
//   npx tsx scripts/grow/towerClear.ts [floors: 1-200 | 5,9] [runs] [times the power asked for] [skill] [far] [salt]
//
// A floor's road is its own, so the runs differ in the hands: one tick in twenty, picked by the run's number, the bot
// decides nothing and what it last did goes on. (Its skill will not do for that: forty runs over a spread of skills
// were a dozen different races.) Somebody who knows what the floor asks for does better: the bot only races and hits
// what is next to it. `far`: try up to so many roads of a floor that comes out unfair, for floors.ts REROLL. `salt`:
// other runs, to look again at what was picked by the first ones.

import { total } from '../../src/lab/core/build';
import type { Add } from '../../src/lab/core/dept';
import { powerOf } from '../../src/lab/core/power';
import { dice } from '../../src/lab/rally/route';
import { type Floor, floorOf, towerFloor } from '../../src/lab/tower/floors';
import { judge, newTally, note } from '../../src/lab/tower/judge';
import { floorOpts } from '../../src/lab/tower/ride';
import { askedFor } from '../../src/lab/tower/table';
import { parseSave } from '../../src/meta';
import { botInput } from '../../src/sim/bot';
import { TICK_HZ } from '../../src/sim/config';
import { careerGear, DIVISIONS, VEHICLES } from '../../src/sim/ladder';
import { World } from '../../src/sim/world';

const [which = '1-200', runs = '40', times = '1', skillArg = '0.75', far = '0', salt = '0'] = process.argv.slice(2);
const [from, to] = which.split('-').map(Number);
const floors = which.includes('-')
  ? Array.from({ length: to - from + 1 }, (_, i) => from + i)
  : which.split(',').map(Number);
const n = Number(runs);
const LAPSE = 0.05;
const FAST = VEHICLES.reduce((best, v, i) => (!v.cls && v.top > VEHICLES[best].top ? i : best), 0);

interface Sum {
  floors: number;
  won: number;
  met: number;
  placed: number;
  few: number;
  many: number;
}
const byKind = new Map<string, Sum>();
const put = (key: string, one: Omit<Sum, 'floors'>): void => {
  const s = byKind.get(key) ?? { floors: 0, won: 0, met: 0, placed: 0, few: 0, many: 0 };
  s.floors++;
  for (const k of ['won', 'met', 'placed', 'few', 'many'] as const) s[k] += one[k];
  byKind.set(key, s);
};

type Got = Omit<Sum, 'floors'>;

function climb(f: Floor): { got: Got; secs: number; power: number } {
  const save = parseSave(null);
  const gear = careerGear(DIVISIONS.length - 1, f.tier);
  save.garage.cur = f.cls ? FAST : gear.vehicle;
  save.up = { ...gear.up };
  const own = askedFor(f.no) * Number(times) - 1000;
  const adds: Add[] = [{ attack: own, defence: own }];
  const got: Got = { won: 0, met: 0, placed: 0, few: 0, many: 0 };
  let secs = 0;
  for (let k = 0; k < n; k++) {
    const w = new World(floorOpts(save, f, adds));
    const t = newTally();
    const hand = dice(4001 + Number(salt), k);
    while (!w.over && w.tick < 400 * TICK_HZ) {
      if (hand() >= LAPSE) botInput(w, Number(skillArg), true);
      w.step();
      for (const e of w.events.splice(0)) note(t, e, w);
    }
    const v = judge(f, t, w.player.place);
    secs += w.time / n;
    if (v.stars) got.won++;
    if (v.met) got.met++;
    if (v.placed) got.placed++;
    if (v.stars & 2) got.few++;
    if (v.stars & 4) got.many++;
  }
  return { got, secs, power: powerOf(total(adds), f.cls) };
}

/** Between a quarter and nine tenths clear it, and each star is there to be had. */
const fair = (g: Got): boolean => g.won >= n / 4 && g.won <= n * 0.9 && Math.min(g.few, g.many) >= n * 0.07;

const moved: string[] = [];
for (const no of floors) {
  let f = floorOf(no);
  let one = climb(f);
  for (let road = 0; road < Number(far) && !fair(one.got); road++) {
    f = towerFloor(no, road);
    one = climb(f);
    if (fair(one.got)) moved.push(`${no}: ${road}`);
  }
  const { got, secs, power } = one;
  const pc = (x: number): string => `${String(Math.round((100 * x) / n)).padStart(3)}%`;
  put(f.kind, got);
  put(`class ${f.cls} season ${f.tier}`, got);
  put('all', got);
  console.log(
    `floor ${String(no).padStart(3)} class ${f.cls} season ${f.tier} power ${power} ${f.kind.padEnd(6)} ${f.want} top ${f.place}: ` +
      `cleared ${pc(got.won)} (condition ${pc(got.met)}, place ${pc(got.placed)}), few falls ${pc(got.few)}, ${f.downs} down ${pc(got.many)}, ${Math.round(secs)} s` +
      `${got.won ? '' : ' NEVER'}${got.few && got.many ? '' : ' STAR'}${fair(got) ? '' : ' UNFAIR'}`,
  );
}
if (moved.length) console.log(`REROLL { ${moved.join(', ')} }`);
for (const [k, s] of byKind)
  console.log(
    `${k.padEnd(18)} ${String(s.floors).padStart(3)} floors: cleared ${Math.round((100 * s.won) / s.floors / n)}%, condition ${Math.round((100 * s.met) / s.floors / n)}%, ` +
      `place ${Math.round((100 * s.placed) / s.floors / n)}%, few falls ${Math.round((100 * s.few) / s.floors / n)}%, down ${Math.round((100 * s.many) / s.floors / n)}%`,
  );
