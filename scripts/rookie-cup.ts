// The rookie cup (a new player's first three races), the numbers S12 promised not to make worse (3.3.108):
// finishing place, the player's falls and the race length, for three players -- the headless beginner of
// first-race-band.ts (follows the road, reads no traffic, never swings) and the bot at two skills.
//
//   npx tsx scripts/rookie-cup.ts [races per row]
//
// The swing between two runs of 200 is a few points of top-3 and about 0.1 of a fall; read nothing finer.
import { World } from '../src/sim/world';
import * as C from '../src/sim/config';
import { botInput } from '../src/sim/bot';

const N = Number(process.argv[2] ?? 200);

/**
 * The beginner's own dice, a stream per race seeded from the race's seed, so two runs of the script ride the
 * same lines. Made fresh for every race: one beginner carried over from the race before kept that race's
 * clock, sat on one line until the new race caught up with it, and rode into whatever came down it.
 */
function beginner(seed: number): (w: World) => void {
  let s = (0x9e3779b9 ^ Math.imul(seed, 0x85ebca6b)) >>> 0 || 1;
  const rnd = () => {
    s ^= s << 13;
    s >>>= 0;
    s ^= s >>> 17;
    s ^= s << 5;
    s >>>= 0;
    return s / 4294967296;
  };
  let want = 0;
  let next = 0;
  return (w) => {
    if (w.tick >= next) {
      want = (rnd() * 2 - 1) * C.EDGE;
      next = w.tick + (1.5 + rnd() * 2.5) * C.TICK_HZ;
    }
    w.input.targetX = w.road.clampWant(want, w.player.z, 30);
  };
}

/**
 * The same beginner on the keys (§3.3.114): it holds the key toward its pick until within 0.4 m of it and
 * lets go, so a bend's outward push (src/sim/bend.ts) carries it wide until it presses again. The pointer
 * beginner above names a spot and the bike holds it, push or no push.
 */
function keys(seed: number): (w: World) => void {
  const pick = beginner(seed);
  return (w) => {
    pick(w);
    const want = w.input.targetX ?? w.player.x;
    w.input.targetX = null;
    const d = want - w.player.x;
    w.input.steer = Math.abs(d) < 0.4 ? 0 : Math.sign(d);
  };
}

const players: [string, (seed: number) => (w: World) => void][] = [
  ['beginner', beginner],
  ['keys', keys],
  ['bot 0.6', () => (w) => botInput(w, 0.6)],
  ['bot 1', () => (w) => botInput(w, 1)],
];

console.log('player    race  place  top3  last3  falls (car/ko/other)  time s');
for (const [name, make] of players) {
  for (let rk = 0; rk < 3; rk++) {
    let place = 0,
      top3 = 0,
      last3 = 0,
      car = 0,
      ko = 0,
      other = 0,
      time = 0;
    for (let seed = 1; seed <= N; seed++) {
      // the rookie cup is three races and its last is the cup's boss race (src/raceOpts.ts, §3.3.110)
      const w = new World({ seed, rookie: rk, boss: rk === 2 });
      const drive = make(seed);
      while (!w.over && w.tick < 240 * C.TICK_HZ) {
        drive(w);
        w.step();
        for (const e of w.events) {
          if (e.type !== 'crash' || e.rider !== 0) continue;
          if (e.cause === 'car') car++;
          else if (e.cause === 'ko') ko++;
          else other++;
        }
        w.events.length = 0;
      }
      place += w.standing;
      if (w.standing <= 3) top3++;
      if (w.standing >= 6) last3++;
      time += w.time;
    }
    const f = (n: number) => (n / N).toFixed(2);
    console.log(
      `${name.padEnd(9)} ${String(rk + 1).padStart(4)}  ${(place / N).toFixed(2).padStart(5)}  ${String(Math.round((top3 / N) * 100)).padStart(3)}%  ${String(Math.round((last3 / N) * 100)).padStart(4)}%  ${f(car + ko + other).padStart(5)} (${f(car)}/${f(ko)}/${f(other)})  ${(time / N).toFixed(1).padStart(6)}`,
    );
  }
}
