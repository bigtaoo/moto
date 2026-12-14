// What the pit's services are worth (T07, §3.3.127): every rung of the career, on the gear `careerGear`
// says a career owns there, the same seeds raced three ways -- as bought for nothing, with the bribe
// (`heatCap` PIT_HEAT) and with the teammate -- and with the bot either running from security (as scripts/career.ts
// rides) or pulling over when one presses it. From those races, the expected value of each service and each
// sponsor deal against what it costs at that rung, in the race's own money.
//
//   npx tsx scripts/pitValue.ts [seeds a rung] [skill 0..1] [first tier] [last tier]
//
// Read a row as: price, then what it brings back on average. A service worth buying for someone is one whose
// value is above its price for at least one kind of player (the runner or the stopper) somewhere in the career.

import { World } from '../src/sim/world';
import * as C from '../src/sim/config';
import * as L from '../src/sim/ladder';
import { botInput } from '../src/sim/bot';
import { parseSave } from '../src/meta';
import { price, stakeOf, insureCap, cleanCap, PIT, kosNeed } from '../src/pit';
import { PIT_HEAT } from '../src/raceOpts';
import { REPAIR_FULL, TUNE_CURVE, WEAR_AT, WEAR_PER_KO } from '../src/tune';
import type { WorldOpts } from '../src/sim/types';

const seeds = Number(process.argv[2] ?? 40);
const skill = Number(process.argv[3] ?? 0.8);
const t0 = Number(process.argv[4] ?? 0);
const t1 = Number(process.argv[5] ?? L.TIERS.length - 1);

interface Race {
  place: number;
  fines: number;
  kos: number;
  prize: number;
}

function race(opts: WorldOpts, comply: boolean): Race {
  const w = new World(opts);
  while (!w.over && w.tick < 400 * C.TICK_HZ) {
    botInput(w, skill, true, comply);
    w.step();
    w.events.length = 0;
  }
  const st = L.stage(opts.div ?? 0, opts.tier ?? 0);
  const prize = (C.PRIZE[w.player.place - 1] ?? 0) * st.prize + w.kos * C.KO_BONUS + w.shoves * C.SHOVE_BONUS;
  return { place: w.player.place, fines: w.fines, kos: w.kos, prize };
}

const mean = (a: number[]) => a.reduce((x, y) => x + y, 0) / Math.max(1, a.length);
const f0 = (n: number) => Math.round(n).toString().padStart(6);
const pc = (n: number) => `${Math.round(n * 100)}%`.padStart(5);

console.log(`${seeds} seeds a rung, skill ${skill}; money is the race's own (not rebuilt)`);
console.log(
  'rung                  bot     fined  fines | insure  value | bribe  value | mate   value | stake podium   kos  clean (win%)',
);
for (let tier = t0; tier <= t1; tier++) {
  for (let div = 0; div < L.DIVISIONS.length; div++) {
    const gear = L.careerGear(div, tier);
    const save = parseSave(null);
    save.div = div;
    save.tier = tier;
    const st = L.stage(div, tier);
    for (const comply of [false, true]) {
      const base: Race[] = [];
      const bribed: Race[] = [];
      const mated: Race[] = [];
      for (let seed = 1; seed <= seeds; seed++) {
        const o: WorldOpts = { seed, div, tier, upgrades: gear.up, vehicle: gear.vehicle };
        base.push(race(o, comply));
        bribed.push(race({ ...o, heatCap: PIT_HEAT }, comply));
        mated.push(race({ ...o, wingman: true }, comply));
      }
      // insurance: the race's fines back up to the cap, or, with none, the dents the race put in
      const cap = insureCap(save);
      const dentCost = (r: Race) =>
        tier < WEAR_AT ? 0 : REPAIR_FULL * Math.min(1, WEAR_PER_KO * r.kos) * st.prize ** TUNE_CURVE;
      const insure = mean(base.map((r) => (r.fines > 0 ? Math.min(r.fines, cap) : dentCost(r))));
      const gain = (with_: Race[]) => mean(with_.map((r, i) => r.prize - r.fines - (base[i].prize - base[i].fines)));
      // the deals: three races in a row from the same rung, each window of three seeds
      const stake = stakeOf(save);
      save.pit = { pace: Math.round(mean(base.map((r) => r.kos)) * 10) };
      const need = kosNeed(save);
      const win = { podium: 0, kos: 0, clean: 0 };
      let windows = 0;
      for (let i = 0; i + PIT.races <= base.length; i++) {
        const w3 = base.slice(i, i + PIT.races);
        windows++;
        if (w3.every((r) => r.place <= 3)) win.podium++;
        if (w3.reduce((a, r) => a + r.kos, 0) >= need) win.kos++;
        if (w3.every((r) => r.fines < cleanCap(save))) win.clean++;
      }
      const ev = (k: keyof typeof win) => (win[k] / windows) * Math.round(stake * PIT.deals[k]) - stake;
      console.log(
        `${st.name.padEnd(21)} ${comply ? 'stops' : 'runs '} ${pc(mean(base.map((r) => (r.fines > 0 ? 1 : 0))))} ${f0(mean(base.map((r) => r.fines)))} | ${f0(price(save, 'insure'))} ${f0(insure)} | ${f0(price(save, 'bribe'))} ${f0(gain(bribed))} | ${f0(price(save, 'mate'))} ${f0(gain(mated))} | ${f0(stake)} ${f0(ev('podium'))} ${f0(ev('kos'))} ${f0(ev('clean'))} (${pc(win.podium / windows)} ${pc(win.kos / windows)} ${pc(win.clean / windows)}) need ${need}`,
      );
    }
  }
}
