// Where the funny bits are: rides whole races headless, the way the browser's `?bot` does, and lists the
// moments worth filming -- the player slapping someone into a car, a haymaker, a landing on a head, the
// player's own wipeouts -- with the tick they happen on. The sim is deterministic and the browser's bot
// calls the same `botInput(world, 0.8)` once per tick, so a race found here is the race the browser
// plays from the same save: `scripts/capture_trailer.mjs --at <tick>` then films exactly that moment.
//
//   npx tsx scripts/gag_hunt.ts [races per setup] > gags.json
//
// Each setup is a save (division, season, ride, hat); `races` walks the save's race count, which is what
// the seed is made from (src/raceOpts.ts).

import { World } from '../src/sim/world';
import { TICK_HZ } from '../src/sim/config';
import { botInput } from '../src/sim/bot';
import { parseSave } from '../src/meta';
import { raceOpts } from '../src/raceOpts';
import type { SimEvent } from '../src/sim/types';

const PER = Number(process.argv[2] ?? 12);
const CAP = [
  { top: 6, steer: 6, hp: 1 },
  { top: 8, steer: 7, hp: 2 },
  { top: 10, steer: 8, hp: 3 },
];

/** The saves raced: a division, a season, the ride and the hat, as make_trailer.mjs writes them. */
const SETUPS = [
  { div: 0, tier: 0, vehicle: 1, hat: 3 },
  { div: 1, tier: 0, vehicle: 2, hat: 4 },
  { div: 2, tier: 1, vehicle: 3, hat: 5 },
  { div: 3, tier: 1, vehicle: 4, hat: 1 },
  { div: 4, tier: 2, vehicle: 5, hat: 2 },
];

export const saveFor = (s: (typeof SETUPS)[number], races: number): string =>
  JSON.stringify({
    div: s.div,
    tier: s.tier,
    races,
    cash: 12000,
    up: CAP[s.tier],
    garage: { cur: s.vehicle, owned: [0, 1, 2, 3, 4, 5] },
    hat: { cur: s.hat, owned: [0, 1, 2, 3, 4, 5, 6] },
  });

interface Gag {
  tick: number;
  w: number;
  what: string;
}

/** How much a moment is worth on screen, or 0. Only what happens near the player is in the shot. */
function gag(e: SimEvent, w: World): Gag | null {
  const p = w.player;
  const near = (id: number) => {
    const r = w.riders[id];
    return Math.abs(r.z - p.z) < 22 && Math.abs(r.x - p.x) < 9;
  };
  const at = (n: number, what: string): Gag => ({ tick: w.tick, w: n, what });
  switch (e.type) {
    case 'shove':
      return e.from === 0 ? at(e.into === 'car' ? 8 : 5, `shove ${e.to} into ${e.into}`) : null;
    case 'hit':
      if (e.from === 0 && e.ko)
        return at(
          4 + (e.power >= 1 ? 2 : 0) + (p.weapon ? 1 : 0),
          `ko ${e.to}${e.power >= 1 ? ' haymaker' : ''}${p.weapon ? ' ' + p.weapon : ''}`,
        );
      if (e.to === 0 && e.ko) return at(3, `player slapped off by ${e.from}`);
      return null;
    case 'land':
      return e.rider === 0 && e.stomp >= 0 ? at(7, `stomp ${e.stomp}`) : null;
    case 'bowl':
      return at(5, 'bowl');
    case 'crash':
      if (e.rider === 0) return e.cause === 'ko' ? null : at(e.cause === 'car' ? 5 : 3, `player into ${e.cause}`);
      return e.cause === 'car' && near(e.rider) ? at(3, `${e.rider} into car`) : null;
    case 'steal':
      return e.from === 0 && e.took ? at(2, `took ${e.kind}`) : null;
    case 'combo':
      return at(2, `combo ${e.n}`);
    default:
      return null;
  }
}

/** Rivals riding close around the player: a shot with nobody in it is no shot. */
function pack(w: World): number {
  const p = w.player;
  let n = 0;
  for (const r of w.riders)
    if (!r.isPlayer && r.state === 'ride' && Math.abs(r.z - p.z) < 20 && Math.abs(r.x - p.x) < 10) n++;
  return n;
}

const out: unknown[] = [];
for (const s of SETUPS) {
  for (let races = 8; races < 8 + PER; races++) {
    const save = saveFor(s, races);
    const opts = raceOpts(parseSave(save), { chase: false, free: null, n: 0 });
    const w = new World(opts);
    const gags: Gag[] = [];
    const packAt: number[] = [];
    while (!w.over && w.tick < 400 * TICK_HZ) {
      botInput(w, 0.8);
      w.step();
      for (const e of w.events) {
        const g = gag(e, w);
        if (g) gags.push(g);
      }
      w.events.length = 0;
      packAt[w.tick] = pack(w);
    }
    // the hover hook: six seconds that open on the pack and land the first gag inside 0.5-1.5 s
    const H = 6 * TICK_HZ;
    let hook = { start: -1, score: 0, first: '', all: [] as string[] };
    for (const g of gags) {
      for (let lead = 15; lead <= 45; lead += 5) {
        const start = g.tick - lead;
        if (start < 4 * TICK_HZ) continue;
        const inside = gags.filter((x) => x.tick >= start + 15 && x.tick < start + H - 10);
        if (inside[0] !== g) continue;
        const score = inside.reduce((a, x) => a + x.w, 0) + (packAt[start] ?? 0);
        if (score > hook.score)
          hook = {
            start,
            score,
            first: g.what,
            all: inside.map((x) => `${((x.tick - start) / TICK_HZ).toFixed(1)}s ${x.what}`),
          };
      }
    }
    out.push({
      setup: s,
      races,
      seed: opts.seed,
      mutator: opts.mutator ?? null,
      end: w.tick,
      place: w.player.place ?? null,
      gags: gags.map((g) => [g.tick, g.w, g.what]),
      hook,
    });
    process.stderr.write(`div ${s.div} races ${races}: ${gags.length} gags, hook ${hook.score} @${hook.start}\n`);
  }
}
console.log(JSON.stringify(out));
