// Who the security buggies go for, and what it costs them (§3.3.283): races ridden by the bot over the whole
// ladder. `npx tsx scripts/buggies.ts [races per rung] [skill]`
import { World } from '../src/sim/world';
import * as L from '../src/sim/ladder';
import { botInput } from '../src/sim/bot';

const [per, skill] = [Number(process.argv[2] ?? 10), Number(process.argv[3] ?? 0.6)];
const t = {
  races: 0,
  buggies: 0,
  rival: 0,
  near: 0,
  nearRival: 0,
  two: 0,
  twoRival: 0,
  fines: 0,
  place: 0,
  top3: 0,
  stuck: 0,
};
const cost: number[] = [];
const free: number[] = [];
for (let tier = 0; tier < 3; tier++)
  for (let div = 0; div < 5; div++) {
    const g = L.careerGear(div, tier);
    for (let s = 1; s <= per; s++) {
      const w = new World({ seed: s * 31 + div * 7 + tier, div, tier, vehicle: g.vehicle, upgrades: g.up });
      let units = 0;
      const due: { id: number; gap: number; at: number; hit: boolean }[] = [];
      while (!w.over && w.tick < 12000) {
        botInput(w, skill, true, true);
        w.step();
        w.events.length = 0;
        for (const d of due) if (w.tick === d.at) (d.hit ? cost : free).push(w.riders[d.id].z - w.player.z - d.gap);
        if (w.patrol.units === units) continue;
        units = w.patrol.units;
        const id = (w.patrol as { target?: number }).target ?? -1;
        const near = w.riders.filter(
          (r) =>
            !r.isPlayer &&
            !r.thug &&
            !r.ally &&
            !r.boss &&
            !r.finished &&
            r.state === 'ride' &&
            Math.abs(r.z - w.player.z) < 30,
        );
        t.buggies++;
        if (id >= 0) t.rival++;
        if (near.length) t.near++;
        if (near.length && id >= 0) t.nearRival++;
        if (near.length === 2 && w.heat < 1) {
          t.two++;
          if (id >= 0) t.twoRival++;
        }
        for (const r of near) due.push({ id: r.id, gap: r.z - w.player.z, at: w.tick + 900, hit: r.id === id });
      }
      t.races++;
      t.fines += w.fines / w.div.prize;
      t.place += w.standing;
      t.stuck += w.patrolStuck;
      if (w.standing <= 3) t.top3++;
    }
  }
const mean = (a: number[]) => (a.reduce((x, y) => x + y, 0) / Math.max(1, a.length)).toFixed(1);
const pc = (a: number, b: number) => `${((100 * a) / Math.max(1, b)).toFixed(0)}%`;
console.log(
  `${t.races} races, bot ${skill}: buggies ${(t.buggies / t.races).toFixed(2)} a race, after a rival ${pc(t.rival, t.buggies)}`,
);
console.log(
  `with rivals near ${pc(t.near, t.buggies)} of them, then after a rival ${pc(t.nearRival, t.near)}; with exactly two and no heat, the player ${pc(t.two - t.twoRival, t.two)} (${t.two})`,
);
console.log(
  `30 s on, against the player: the rival it was after ${mean(cost)} m (${cost.length}), the others there ${mean(free)} m (${free.length})`,
);
console.log(
  `fines ${(t.fines / t.races).toFixed(0)} a race, place ${(t.place / t.races).toFixed(2)}, top three ${pc(t.top3, t.races)}, stuck ${t.stuck}`,
);
