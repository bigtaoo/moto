// How often a rally level is cleared at the power it asks for: the bot rides whole runs by the game's own rules
// (src/lab/rally), picking a mod the way somebody in a hurry would. G12's mark: 30-60% at x1, every level.
//
//   npx tsx scripts/grow/rallyClear.ts [levels: 1-30 | 5,9] [runs] [times the power asked for] [skill]
//
// A run is up to eight stages of 0.6 of a race, about a second and a half: 100 runs of all thirty levels are
// over an hour on one core, so give each process a few levels.

import { powerOf } from '../../src/lab/core/power';
import { total } from '../../src/lab/core/build';
import type { Add } from '../../src/lab/core/dept';
import { deal } from '../../src/lab/rally/deal';
import { MODS } from '../../src/lab/rally/mods';
import { stageOpts } from '../../src/lab/rally/ride';
import { type Run, picking } from '../../src/lab/rally/run';
import { askedFor, cellOf, DENT, OK, SLIPS, STAGES } from '../../src/lab/rally/table';
import { parseSave } from '../../src/meta';
import { botInput } from '../../src/sim/bot';
import { LAB_TOP } from '../../src/sim/classes';
import { TICK_HZ } from '../../src/sim/config';
import { careerGear, DIVISIONS, VEHICLES } from '../../src/sim/ladder';
import { World } from '../../src/sim/world';

const [which = '1-30', runs = '100', times = '1', skillArg = '0.75'] = process.argv.slice(2);
const [from, to] = which.split('-').map(Number);
const levels = which.includes('-')
  ? Array.from({ length: to - from + 1 }, (_, i) => from + i)
  : which.split(',').map(Number);
const skill = Number(skillArg);
const FAST = VEHICLES.reduce((best, v, i) => (!v.cls && v.top > VEHICLES[best].top ? i : best), 0);

/** Worth more the further on the list: what somebody who reads only the names takes. A curse one time in three. */
function choose(r: Run): number {
  const mod = (i: number) => MODS[i];
  const want = (i: number): number => {
    const m = mod(i);
    if (m.deed === 'slip') return 9;
    if (m.deed === 'tape') return r.wear > 0.5 ? 7 : 2;
    if (m.mate) return 6;
    if (m.weapon) return 5;
    if (m.kind === 'stat') return 4 + ((m.add?.attack ?? 0) + (m.add?.defence ?? 0)) / 30;
    if (m.curse) return (r.seed + r.at) % 3 === 0 ? 8 : 0;
    return 3;
  };
  return r.offer.reduce((a, b) => (want(b) > want(a) ? b : a));
}

for (const lv of levels) {
  const { cls, tier } = cellOf(lv);
  const save = parseSave(null);
  const gear = careerGear(DIVISIONS.length - 1, tier);
  save.garage.cur = cls ? FAST : gear.vehicle;
  save.up = { ...gear.up };
  const own = askedFor(lv) * Number(times) - 1000;
  const adds: Add[] = [{ attack: own, defence: own }];
  const got = { won: 0, stages: 0, top3: 0, falls: 0, secs: 0, at: Array.from({ length: STAGES }, () => 0) };
  for (let k = 0; k < Number(runs); k++) {
    const r: Run = {
      lv,
      w: 1000 + k,
      seed: 7919 * (k + 1),
      at: 0,
      slips: SLIPS,
      wear: 0,
      picks: [],
      offer: [],
      on: false,
      left: 0,
      ad: true,
      stake: 0,
      cash: 0,
      pts: 0,
    };
    while (r.at < STAGES && r.slips > 0) {
      const w = new World(stageOpts(save, r, adds));
      while (!w.over && w.tick < 400 * TICK_HZ) {
        botInput(w, skill, true);
        w.step();
        w.events.length = 0;
      }
      got.stages++;
      got.falls += w.crashes;
      got.secs += w.time;
      if (w.player.place > OK) {
        r.slips--;
        got.at[r.at]++;
      } else got.top3++;
      r.wear = Math.min(1, r.wear + w.crashes * DENT);
      r.at++;
      if (!picking(r)) continue;
      r.offer = deal(save, r, adds);
      const i = choose(r);
      r.picks.push(i);
      if (MODS[i].deed === 'tape') r.wear /= 2;
      if (MODS[i].deed === 'slip') r.slips++;
    }
    if (r.slips > 0) got.won++;
  }
  const n = Number(runs);
  console.log(
    `lv ${String(lv).padStart(2)} class ${cls} season ${tier} power ${powerOf(total(adds), cls)} (top ${LAB_TOP[cls]}): cleared ${Math.round((100 * got.won) / n)}%, ` +
      `top three ${Math.round((100 * got.top3) / got.stages)}%, ${(got.stages / n).toFixed(1)} stages, ${(got.falls / got.stages).toFixed(1)} falls, ` +
      `${Math.round(got.secs / n)} s a run, lost at ${got.at.join(' ')}`,
  );
}
