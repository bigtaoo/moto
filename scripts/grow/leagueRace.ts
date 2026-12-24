// What a league race is worth to the bot, group by group, at several times the power the group is about: the
// numbers the dummies' own scores are set from (src/lab/league/field.ts), and where ten such races would end the
// week. G20's mark: 4th to 10th at x1, the top five mostly at x1.15, below the 12th mostly at x0.8.
//
//   npx tsx scripts/grow/leagueRace.ts [groups: 0-7 | 0,3] [weeks of ten races] [times the power: 0.8,1,1.15] [skill]
//
// A race is about a quarter of a second to half a second of one core.

import { dailyScore } from '../../src/dailyDay';
import type { Add } from '../../src/lab/core/dept';
import { bestSum, fieldOf, ptsAt } from '../../src/lab/league/field';
import { leagueOpts } from '../../src/lab/league/ride';
import { askedFor, cellOf, KEEP, PAR } from '../../src/lab/league/table';
import { parseSave } from '../../src/meta';
import { botInput } from '../../src/sim/bot';
import { TICK_HZ } from '../../src/sim/config';
import { careerGear, DIVISIONS, VEHICLES } from '../../src/sim/ladder';
import { World } from '../../src/sim/world';
import { weekEnd } from '../../src/weekly';

const [which = '0-7', weeks = '10', timesArg = '0.8,1,1.15', skillArg = '0.75'] = process.argv.slice(2);
const [from, to] = which.split('-').map(Number);
const groups = which.includes('-')
  ? Array.from({ length: to - from + 1 }, (_, i) => from + i)
  : which.split(',').map(Number);
const FAST = VEHICLES.reduce((best, v, i) => (!v.cls && v.top > VEHICLES[best].top ? i : best), 0);
const mid = (a: number[]): number => [...a].sort((x, y) => x - y)[Math.floor(a.length / 2)];

for (const g of groups)
  for (const times of timesArg.split(',').map(Number)) {
    const { cls, tier } = cellOf(g);
    const save = parseSave(null);
    save.garage.cur = cls ? FAST : careerGear(DIVISIONS.length - 1, tier).vehicle;
    const own = askedFor(g) * times - 1000;
    const adds: Add[] = [{ attack: own, defence: own }];
    const pts: number[] = [];
    const places: number[] = [];
    const ends: number[] = [];
    let secs = 0;
    for (let k = 0; k < Number(weeks); k++) {
      const w = 2900 + k;
      const week: number[] = [];
      for (let n = 0; n < KEEP; n++) {
        const world = new World(leagueOpts(save, { w, g, n }, adds));
        while (!world.over && world.tick < 400 * TICK_HZ) {
          botInput(world, Number(skillArg), true);
          world.step();
          world.events.length = 0;
        }
        week.push(dailyScore(world, world.crashes).total);
        places.push(world.player.place);
        secs += world.time;
      }
      pts.push(...week);
      const mine = bestSum(week);
      ends.push(1 + fieldOf(w, g).filter((d) => ptsAt(d, w, weekEnd(w)) > mine).length);
    }
    const mean = pts.reduce((a, b) => a + b, 0) / pts.length;
    const sd = Math.sqrt(pts.reduce((a, b) => a + (b - mean) ** 2, 0) / pts.length);
    const share = (f: (n: number) => boolean) => Math.round((100 * ends.filter(f).length) / ends.length);
    console.log(
      `group ${g} x${times}: ${Math.round(mean)} points a race (sd ${Math.round(sd)}), podium ${Math.round((100 * places.filter((p) => p <= 3).length) / places.length)}%, ` +
        `${Math.round(secs / places.length)} s, week ends ${mid(ends)} (up ${share((e) => e <= 5)}%, below 12th ${share((e) => e > 12)}%, last five ${share((e) => e > 15)}%)`,
    );
    const by = Array.from({ length: 8 }, (_, i) => pts.filter((_, k) => places[k] === i + 1));
    console.log(
      `  by place, of PAR: ${by.map((a) => (a.length ? (a.reduce((x, y) => x + y, 0) / a.length / PAR[g]).toFixed(2) : '-')).join(' ')}`,
    );
  }
