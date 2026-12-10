// Each rival's habit in numbers (3.3.108): how often its big moment comes per race, and what it does to its
// riding -- how far it strays from its lane, how often it is right behind or in front of someone, how many
// weapons it picks up, how often it starts a fight -- so the habits can be told apart without the view.
//
//   npx tsx scripts/rival-traits.ts [races] [division] [trace-seed]
//
// With a trace seed it also writes a CSV of every rival's x, z and speed at 10 Hz for that race
// (to stdout after the table), for the x-over-time chart in the round log.
import { World } from '../src/sim/world';
import * as C from '../src/sim/config';
import { botInput } from '../src/sim/bot';

const N = Number(process.argv[2] ?? 100);
const div = Number(process.argv[3] ?? 0);
const traceSeed = process.argv[4] === undefined ? -1 : Number(process.argv[4]);

const R = C.ROSTER.length;
const moments = new Array<number>(R + 1).fill(0);
const pickups = new Array<number>(R + 1).fill(0);
const swings = new Array<number>(R + 1).fill(0);
const hitsOnPlayer = new Array<number>(R + 1).fill(0);
const wander = new Array<number>(R + 1).fill(0); // mean |x - own lane centre|
const start = new Array<number>(R + 1).fill(0); // metres ridden in the first 10 s
const samples = new Array<number>(R + 1).fill(0);
const placeSum = new Array<number>(R + 1).fill(0);

function run(seed: number, trace: string[] | null): void {
  const w = new World({ seed, div });
  while (!w.over && w.tick < 240 * C.TICK_HZ) {
    botInput(w, 1);
    w.step();
    for (const e of w.events) {
      if (e.type === 'trait') moments[e.rider]++;
      else if (e.type === 'pickup' && e.rider >= 1 && e.rider <= R) pickups[e.rider]++;
      else if (e.type === 'swing' && e.rider >= 1 && e.rider <= R) swings[e.rider]++;
      else if (e.type === 'hit' && e.to === 0 && e.from >= 1 && e.from <= R) hitsOnPlayer[e.from]++;
    }
    w.events.length = 0;
    if (w.countdown === 0 && w.tick % 3 === 0) {
      for (let i = 1; i <= R; i++) {
        const r = w.riders[i];
        if (r.state !== 'ride' || r.finished) continue;
        wander[i] += Math.abs(r.x - C.LANE_X[r.lane]);
        samples[i]++;
      }
      if (trace)
        trace.push(
          [
            w.time.toFixed(1),
            ...w.riders.slice(0, R + 1).map((r) => `${r.x.toFixed(2)},${r.z.toFixed(1)},${r.speed.toFixed(1)}`),
          ].join(','),
        );
    }
    if (Math.abs(w.time - 10) < C.DT / 2) for (let i = 1; i <= R; i++) start[i] += w.riders[i].z;
  }
  for (let i = 1; i <= R; i++) placeSum[i] += w.riders[i].place;
}

for (let s = 1; s <= N; s++) run(s, null);
const f = (x: number, d = 2) => x.toFixed(d).padStart(7);
console.log(`division ${div}, ${N} races, bot 1`);
console.log('rival      trait       moments/race  pickups  swings  hits on you  off-lane m  metres at 10 s  place');
for (let i = 1; i <= R; i++) {
  const r = new World({ seed: 1, div }).riders[i];
  console.log(
    `${r.name.padEnd(10)} ${r.trait.padEnd(10)} ${f(moments[i] / N)}      ${f(pickups[i] / N)} ${f(swings[i] / N, 1)} ${f(hitsOnPlayer[i] / N)}      ${f(wander[i] / Math.max(1, samples[i]))}     ${f(start[i] / N, 0)}       ${f(placeSum[i] / N, 1)}`,
  );
}
if (traceSeed >= 0) {
  const t: string[] = [];
  run(traceSeed, t);
  const head = [
    't',
    ...new World({ seed: 1, div }).riders.slice(0, R + 1).flatMap((r) => [`${r.name}_x`, `${r.name}_z`, `${r.name}_v`]),
  ];
  console.log('\n' + head.join(','));
  for (const l of t) console.log(l);
}
