// Which cars floor the player, and what those cars were doing (3.3.284): the player said cars that "suddenly turn"
// keep hitting them. Per race, over every rung on the gear the career brings there: how often a car going their
// way changes lane, how long its indicator had been on when it started to move, and the player's falls to
// traffic by what the car was up to.
//
//   npx tsx scripts/carHits.ts [races per rung] [skill]
import { World } from '../src/sim/world';
import * as C from '../src/sim/config';
import * as L from '../src/sim/ladder';
import { botInput } from '../src/sim/bot';

const N = Number(process.argv[2] ?? 20);
const skill = Number(process.argv[3] ?? 0.8);
const hits = { turning: 0, waiting: 0, oncoming: 0, drift: 0, lane: 0 };
let races = 0;
let changes = 0;
let unlit = 0;
let least = Infinity;
let place = 0;
for (let tier = 0; tier < L.TIERS.length; tier++) {
  for (let div = 0; div < L.DIVISIONS.length; div++) {
    const g = L.careerGear(div, tier);
    for (let s = 1; s <= N; s++) {
      const w = new World({ seed: s * 7 + div, div, tier, vehicle: g.vehicle, upgrades: g.up });
      const p = w.player;
      races++;
      const was = new Map<number, { lane: number; lit: number; moved: number }>();
      while (!w.over && w.tick < 300 * C.TICK_HZ) {
        botInput(w, skill, true);
        w.step();
        for (const c of w.cars) {
          const b = was.get(c.id) ?? { lane: c.lane, lit: 0, moved: -999 };
          if (c.lane !== b.lane && c.speed >= 0) {
            changes++;
            if (b.lit < 3 * C.TICK_HZ) unlit++;
            least = Math.min(least, b.lit / C.TICK_HZ);
            b.moved = w.tick;
          }
          const lit = (c as { turn?: number }).turn;
          b.lit = lit ? b.lit + 1 : 0;
          b.lane = c.lane;
          was.set(c.id, b);
        }
        for (const e of w.events) {
          if (e.type !== 'crash' || e.rider !== 0 || e.cause !== 'car') continue;
          let by = w.cars[0];
          for (const c of w.cars)
            if (Math.abs(c.z - p.z) + Math.abs(c.x - p.x) < Math.abs(by.z - p.z) + Math.abs(by.x - p.x)) by = c;
          if (by.speed < 0) hits.oncoming++;
          else if (w.tick - (was.get(by.id)?.moved ?? -999) < 1.5 * C.TICK_HZ) hits.turning++;
          else if (by.speed < 3) hits.waiting++;
          else if (Math.abs(p.x - C.LANE_X[by.lane]) > C.CAR.halfW + C.CAR.riderHalfW) hits.drift++;
          else hits.lane++;
        }
        w.events.length = 0;
      }
      place += p.place;
    }
  }
}
const r = (x: number) => (x / races).toFixed(3);
console.log(
  `${races} races, bot ${skill}: lane changes ${r(changes)}, of them lit under 3 s ${r(unlit)} (shortest ${least.toFixed(2)} s)`,
);
console.log(
  `falls to traffic: car changing lane ${r(hits.turning)}  stopped at the cones ${r(hits.waiting)}  oncoming ${r(hits.oncoming)}  wandering ${r(hits.drift)}  dead ahead ${r(hits.lane)}   place ${(place / races).toFixed(2)}`,
);
