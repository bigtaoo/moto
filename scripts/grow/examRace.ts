// How often a rider is in front of the examiner (§3.3.220): the licence exam is passed ahead of him, wherever that is
// (src/lab/licence/rules.ts), and the probe's table only knows places. The bot sits the exam of each class at several
// times the power it asks for; ./licence.ts keeps the shares by place.
//
//   npx tsx scripts/grow/examRace.ts [classes: 0,1,2,3,4,5] [races] [times: 0.9,1,1.1] [skill: 0.8]
//
// A race is about a third of a second of one core.

import '../../src/sim/classParts'; // the class rules, which come with the lab (classSlot.ts)
import { felt } from '../../src/lab/core/build';
import { botInput } from '../../src/sim/bot';
import { capped, PLAIN, through } from '../../src/sim/build';
import { CLASSES } from '../../src/sim/classes';
import { TICK_HZ } from '../../src/sim/config';
import { standing } from '../../src/sim/fun';
import { careerGear, DIVISIONS, VEHICLES } from '../../src/sim/ladder';
import { CLASS_RULES } from '../../src/sim/roads';
import { World } from '../../src/sim/world';

const [which = '0,1,2,3,4,5', races = '200', timesArg = '0.9,1,1.1', skill = '0.8'] = process.argv.slice(2);
const FAST = VEHICLES.reduce((best, v, i) => (!v.cls && v.top > VEHICLES[best].top ? i : best), 0);
const WEEK = 7 * 86_400_000;
/** The exam is ridden where the class was won: its last season's last road. */
const TIER = 2;
const DIV = DIVISIONS.length - 1;

const rode = new Array(8).fill(0);
const ahead = new Array(8).fill(0);
for (const cls of which.split(',').map(Number))
  for (const times of timesArg.split(',').map(Number)) {
    const foe = CLASSES[cls].foe[TIER];
    const build = capped({ ...PLAIN, dealt: felt(foe * times, foe), taken: through(felt(foe * times, foe)) }, cls);
    let passed = 0;
    let podium = 0;
    let second = 0;
    for (let n = 0; n < Number(races); n++) {
      const w = new World({
        seed: 9000 + n,
        div: DIV,
        tier: TIER,
        cls,
        build,
        upgrades: { ...careerGear(DIV, TIER).up },
        vehicle: FAST,
        boss: true,
        ...(cls ? { arms: cls } : null),
        ...(CLASS_RULES[cls].twist ? { mutator: standing(0, n * WEEK, false) } : null),
      });
      while (!w.over && w.tick < 400 * TICK_HZ) {
        botInput(w, Number(skill), true);
        w.step();
        w.events.length = 0;
      }
      const { place } = w.player;
      const won = place < w.placeOf(w.riders[w.boss]);
      rode[place - 1]++;
      if (won) ahead[place - 1]++;
      if (won) passed++;
      if (place <= 3) podium++;
      if (place <= 2) second++;
    }
    const pct = (k: number): string => `${Math.round((100 * k) / Number(races))}%`;
    console.log(`class ${cls} x${times}: passed ${pct(passed)}, top two ${pct(second)}, podium ${pct(podium)}`);
  }
console.log(`ahead of him, by place: ${ahead.map((k, i) => (rode[i] ? (k / rode[i]).toFixed(2) : '-')).join(' ')}`);
console.log(`races, by place: ${rode.join(' ')}`);
