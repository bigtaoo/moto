// The bot on the bounty hunt as the game sets it up (G21): by level and by how the player's numbers stand to the
// boss's, what a run knocks off it and how often a week's three runs cross each line.
//
//   npx tsx scripts/grow/huntProbe.ts [levels 1,4,10,21] [weeks 12] [player's numbers of the boss's, 0.8,1,1.15] [skill 0.75]
//
// With `=1300` in the third place the player's numbers are 1300 whatever the level: the same player, higher bosses.

import type { Add } from '../../src/lab/core/dept';
import { huntOpts } from '../../src/lab/hunt/ride';
import { askedFor, cellOf, KEEP, LINES, over } from '../../src/lab/hunt/table';
import { parseSave } from '../../src/meta';
import { careerGear, DIVISIONS, VEHICLES } from '../../src/sim/ladder';
import { huntRun, type HuntRun } from './huntRace';

const [levels = '1,4,10,21', weeks = '12', timesArg = '0.8,1,1.15', skill = '0.75'] = process.argv.slice(2);
const FAST = VEHICLES.reduce((best, v, i) => (!v.cls && v.top > VEHICLES[best].top ? i : best), 0);
const fixed = timesArg.startsWith('=');
const all: HuntRun[] = [];
const avg = (a: number[]) => a.reduce((x, y) => x + y, 0) / a.length;

for (const lv of levels.split(',').map(Number))
  for (const t of timesArg.replace('=', '').split(',').map(Number)) {
    const { cls, tier } = cellOf(lv);
    const save = parseSave(null);
    save.garage.cur = cls ? FAST : careerGear(DIVISIONS.length - 1, tier).vehicle;
    const own = (fixed ? t : askedFor(lv) * t) - 1000;
    const adds: Add[] = [{ attack: own, defence: own }];
    const runs: HuntRun[] = [];
    const sums: number[] = [];
    for (let k = 0; k < Number(weeks); k++) {
      const week = Array.from({ length: KEEP }, (_, n) =>
        huntRun(huntOpts(save, { w: 2944 + k, lv, n }, adds), Number(skill)),
      );
      sums.push(week.reduce((a, r) => a + r.score, 0));
      runs.push(...week);
    }
    all.push(...runs);
    const scores = runs.map((r) => r.score);
    const m = avg(scores);
    const se = Math.sqrt(avg(scores.map((s) => (s - m) ** 2)) / scores.length);
    const pass = LINES.map((_, i) => {
      const p = sums.filter((s) => over(s) > i).length / sums.length;
      return `${Math.round(100 * p)}±${Math.round(100 * Math.sqrt((p * (1 - p)) / sums.length))}%`;
    });
    console.log(
      `level ${lv} (${askedFor(lv)}) ${fixed ? 'own' : 'x'}${t}: ${Math.round(m)}±${Math.round(se)} a run, week ${Math.round(avg(sums))}, lines ${pass.join(' ')}, ` +
        `reach ${avg(runs.map((r) => r.reach)).toFixed(2)}, down ${avg(runs.map((r) => r.down)).toFixed(2)}, falls ${avg(runs.map((r) => r.own)).toFixed(1)}, ` +
        `furthest ${Math.round(Math.max(...runs.map((r) => r.world.player.z)))} of ${runs[0].world.length}`,
    );
  }
const share = (f: (r: HuntRun) => boolean) => all.filter(f).length;
console.log(
  `${all.length} runs: boss off its bike ${avg(all.map((r) => r.falls)) * all.length}, staggers ${Math.min(...all.map((r) => r.staggers))}+ a run, ` +
    `never hit in ${share((r) => !r.blows)}, in reach ${avg(all.map((r) => r.reach)).toFixed(3)} (under half in ${share((r) => r.reach < 0.5)}), ended short of 90 s ${share((r) => r.world.time < 90)}`,
);
