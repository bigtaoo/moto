// The bot on a bounty hunt (G21): what the probe and the tests ask one.

import { botInput } from '../../src/sim/bot';
import type { WorldOpts } from '../../src/sim/types';
import { Prng } from '../../src/sim/rng';
import { World } from '../../src/sim/world';

export interface HuntRun {
  score: number;
  bars: number;
  blows: number;
  bumps: number;
  /** Times the boss staggered, and times it came off (never). */
  staggers: number;
  falls: number;
  /** Shares of the ninety seconds: the boss in arm's reach, within ten metres, and the player on the ground. */
  reach: number;
  near: number;
  down: number;
  /** The player's own falls. */
  own: number;
  world: World;
}

/** One hunt ridden by a bot of `skill`; one moment in twenty its hands do nothing, so no two runs are the same. */
export function huntRun(opts: WorldOpts, skill: number, dice = opts.seed): HuntRun {
  const w = new World(opts);
  const rng = new Prng(dice * 41 + 3);
  const b = w.riders[w.boss];
  const n = { staggers: 0, falls: 0, reach: 0, near: 0, down: 0, own: 0 };
  let ticks = 0;
  while (!w.over) {
    botInput(w, skill);
    if (rng.float() < 0.05) w.input.attack = false;
    w.step();
    for (const e of w.events) {
      if (e.type === 'shrug' || (e.type === 'hit' && e.to === b.id)) n.staggers++;
      if (e.type === 'crash') {
        if (e.rider === b.id) n.falls++;
        if (e.rider === 0) n.own++;
      }
    }
    w.events.length = 0;
    if (w.countdown > 0) continue;
    if (b.state !== 'ride') n.falls++;
    ticks++;
    if (w.targetFor(w.player)?.id === b.id) n.reach++;
    if (w.player.state !== 'ride') n.down++;
    else if (Math.abs(b.z - w.player.z) < 10) n.near++;
  }
  const h = w.hunt;
  if (!h) throw new Error('not a hunt');
  return {
    ...n,
    score: h.score,
    bars: h.bars,
    blows: h.blows,
    bumps: h.bumps,
    reach: n.reach / ticks,
    near: n.near / ticks,
    down: n.down / ticks,
    world: w,
  };
}
