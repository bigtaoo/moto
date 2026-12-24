// What the recommended power (src/lab/core/power.ts) is worth: a bot rides one class and season at so many times
// it, felt the way the game feels it (src/lab/core/build.ts). Prints the top-three share, the mean place and the
// falls a race. G03's marks, for class D's Pro and Legend: 35-65% at x1, under 25% at x0.8, over 90% at x1.3.
//
//   npx tsx scripts/grow/level.ts <class 0-6> <season 0-2> <skill 0-1> <times> [share of the lab's top speed] [races]
//
// 200 races take half a minute; run the cells side by side.

import '../../src/sim/classParts'; // the class rules, which come with the lab (classSlot.ts)
import { felt } from '../../src/lab/core/build';
import { recommended } from '../../src/lab/core/power';
import { botInput } from '../../src/sim/bot';
import { capped, PLAIN, through } from '../../src/sim/build';
import { CLASSES, LAB_TOP } from '../../src/sim/classes';
import { TICK_HZ } from '../../src/sim/config';
import { careerGear, DIVISIONS, VEHICLES } from '../../src/sim/ladder';
import { World } from '../../src/sim/world';

const [cls, tier, skill, times, lab = 0, races = 200] = process.argv.slice(2).map(Number);
if (!(times > 0)) throw new Error('level.ts <class> <season> <skill> <times> [lab] [races]');
const FAST = VEHICLES.reduce((best, v, i) => (!v.cls && v.top > VEHICLES[best].top ? i : best), 0);
const mine = felt(recommended(cls, tier) * times, CLASSES[cls].foe[tier]);
const build = capped({ ...PLAIN, dealt: mine, taken: through(mine), top: Math.round(LAB_TOP[cls] * lab) }, cls);

const sum = { top3: 0, place: 0, falls: 0 };
for (let seed = 1; seed <= races; seed++) {
  const div = seed % DIVISIONS.length;
  const gear = careerGear(div, tier);
  const vehicle = cls ? FAST : gear.vehicle;
  const w = new World({ seed: seed + 5000, div, tier, cls, build, upgrades: { ...gear.up }, vehicle });
  while (!w.over && w.tick < 400 * TICK_HZ) {
    botInput(w, skill, true);
    w.step();
    w.events.length = 0;
  }
  sum.top3 += w.player.place <= 3 ? 1 : 0;
  sum.place += w.player.place;
  sum.falls += w.crashes;
}
console.log(
  `class ${cls} season ${tier} skill ${skill} x${times}: top three ${Math.round((100 * sum.top3) / races)}%, ` +
    `place ${(sum.place / races).toFixed(2)}, ${(sum.falls / races).toFixed(1)} falls`,
);
