// Who rides past the player, and how fast (3.3.282): the player said a rival "suddenly and easily" overtook a
// bike with every speed upgrade its season sells. Per rung, on the gear the career brings there: passes a
// race while the player is riding, how many of them were done at a speed the player's own bike can't reach
// ("over your top"), by what (the rubber band, a hunt, a fight, a habit's burst), and by how much at the
// most; then what the race is like otherwise, so a fix can be held against the fights it might cost.
//
//   npx tsx scripts/overtakes.ts [races per rung] [skill] [fight|race]
import { World } from '../src/sim/world';
import * as C from '../src/sim/config';
import * as L from '../src/sim/ladder';
import { botInput } from '../src/sim/bot';

const N = Number(process.argv[2] ?? 40);
const skill = Number(process.argv[3] ?? 0.8);
const fight = process.argv[4] !== 'race';

const f = (x: number, d = 1, w = 6) => x.toFixed(d).padStart(w);
console.log(`${N} races a rung, bot ${skill} ${fight ? 'fight' : 'race'}`);
console.log(
  'rung                    top  passes  over  band  hunt fight burst  worst   near  place   KOs falls  top3  secs  topspeed% ',
);
const all = { passes: 0, over: 0, near: 0, place: 0, kos: 0, falls: 0 };
let rungs = 0;
for (let tier = 0; tier < L.TIERS.length; tier++) {
  for (let div = 0; div < L.DIVISIONS.length; div++) {
    const g = L.careerGear(div, tier);
    const n = { passes: 0, over: 0, band: 0, hunt: 0, fight: 0, burst: 0 };
    let worst = 0;
    let near = 0;
    let ticks = 0;
    let fast = 0;
    let place = 0;
    let top3 = 0;
    let kos = 0;
    let falls = 0;
    let secs = 0;
    for (let s = 1; s <= N; s++) {
      const w = new World({ seed: s * 7 + div, div, tier, vehicle: g.vehicle, upgrades: g.up });
      const p = w.player;
      const was = w.riders.map((r) => r.z - p.z);
      while (!w.over && w.tick < 300 * C.TICK_HZ) {
        botInput(w, skill, fight);
        w.step();
        falls += w.events.filter((e) => e.type === 'crash' && e.rider === 0).length;
        w.events.length = 0;
        const riding = p.state === 'ride' && !p.finished && w.countdown === 0;
        if (riding) {
          ticks++;
          if (p.speed >= p.top * 0.93) fast++;
        }
        for (const r of w.riders) {
          const gap = r.z - p.z;
          const from = was[r.id];
          was[r.id] = gap;
          if (r === p || r.ally || !riding || r.state !== 'ride' || r.finished) continue;
          if (Math.abs(gap) < 20) near++;
          if (from >= 0 || gap < 0) continue;
          n.passes++;
          if (r.speed <= p.top + 0.05) continue;
          n.over++;
          worst = Math.max(worst, r.speed - p.top);
          if (r.huntT > 0 || r.thug) n.hunt++;
          else if (r.intent === 'harass') n.fight++;
          else if (r.traitT > 0) n.burst++;
          else n.band++;
        }
      }
      place += p.place;
      if (p.place <= 3) top3++;
      kos += w.kos;
      secs += w.time;
    }
    const name = `${L.TIERS[tier].name} ${L.DIVISIONS[div].name}`;
    console.log(
      `${name.padEnd(22)} ${f(C.PLAYER_BASE.top + L.VEHICLES[g.vehicle].top + g.up.top * L.UPGRADE_STEP.top, 1, 4)} ${f(n.passes / N, 1, 7)} ${f(n.over / N, 1, 5)} ${f(n.band / N, 1, 5)} ${f(n.hunt / N, 1, 5)} ${f(n.fight / N, 1, 5)} ${f(n.burst / N, 1, 5)} ${f(worst)} ${f(near / ticks, 2)} ${f(place / N, 2)} ${f(kos / N, 1, 5)} ${f(falls / N, 1, 5)} ${f((100 * top3) / N, 0, 4)}% ${f(secs / N, 0, 5)} ${f((100 * fast) / ticks, 0, 6)}`,
    );
    all.passes += n.passes / N;
    all.over += n.over / N;
    all.near += near / ticks;
    all.place += place / N;
    all.kos += kos / N;
    all.falls += falls / N;
    rungs++;
  }
}
console.log(
  `mean: passes ${f(all.passes / rungs, 2)}  over your top ${f(all.over / rungs, 2)}  rivals within 20 m ${f(all.near / rungs, 2)}  place ${f(all.place / rungs, 2)}  KOs ${f(all.kos / rungs, 2)}  falls ${f(all.falls / rungs, 2)}`,
);
