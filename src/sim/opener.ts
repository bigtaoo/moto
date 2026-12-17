// §3.3.145: the first race's opening laugh. Of the 23 Playgama sessions that left race 1 inside 30 s of
// platform time (11-26..12-16), the median left 15 s in, most of them still at the back of the grid with
// nothing yet having happened to anybody. So a second after GO in a new player's very first race, two of
// the rivals right ahead fall out: one swerves across and slaps its neighbour off the scooter, in plain
// view, and the tumble and the slow, sheepish get-up (src/sim/down.ts, unshortened) play out in front of
// the player. Deterministic: the pair is read off where the grid rides then; no dice.

import * as C from './config';
import { knockOff } from './combat';
import type { Rider } from './types';
import type { World } from './world';

/**
 * `at`: ticks after GO the swing starts; it lands `wind` ticks later. The pair rides side by side (at most
 * `dz` apart along the road, `dx` across) between `ahead[0]` and `ahead[1]` metres ahead of the player; the
 * one swinging lunges across at `lunge` m/s until it is `close` alongside, so the blow lands from beside
 * them. Of the pairs, the one whose victim rides nearest the player's line, so the tumble is right ahead.
 */
export const SCUFFLE = {
  at: 15,
  wind: 14,
  ahead: [3, 20] as const,
  dz: 1.5,
  dx: [1.5, 4.5] as const,
  lunge: 8.5,
  close: 1.3,
};

/** The scuffle in the one race it happens: who swings, who goes down, and the tick the blow lands. */
export interface Scuffle {
  a: number;
  v: number;
  land: number;
}

/** Only in a single player's first career race. */
const wanted = (w: World): boolean => w.rookie === 0 && !w.chase && w.seatCount === 1;

const racing = (r: Rider): boolean => !r.isPlayer && !r.thug && !r.ally && !r.boss && r.state === 'ride';

/** Once a tick, after the rivals think: picks the pair at `SCUFFLE.at`, lands the blow a wind-up later. */
export function openerScuffle(w: World): void {
  if (!wanted(w)) return;
  if (w.tick - Math.round(C.COUNTDOWN_S * C.TICK_HZ) === SCUFFLE.at && !w.scuffle) pick(w);
  const s = w.scuffle;
  if (!s || w.tick > s.land) return;
  const a = w.riders[s.a];
  const v = w.riders[s.v];
  if (a.state !== 'ride' || v.state !== 'ride') return;
  // the lunge: keeps carrying the one swinging across until it is alongside, then the blow
  if (w.tick < s.land) {
    if (Math.abs(v.x - a.x) > SCUFFLE.close) a.vx = a.atkSide * SCUFFLE.lunge;
    return;
  }
  a.atkSide = v.x >= a.x ? 1 : -1;
  w.events.push({
    type: 'hit',
    from: a.id,
    to: v.id,
    side: a.atkSide,
    dmg: v.hp,
    ko: true,
    counter: false,
    power: 0,
  });
  v.hp = 0;
  knockOff(w, v, a);
}

function pick(w: World): void {
  const p = w.player;
  const s: Scuffle = { a: -1, v: -1, land: -1 };
  const near = w.riders.filter((r) => racing(r) && r.z - p.z >= SCUFFLE.ahead[0] && r.z - p.z <= SCUFFLE.ahead[1]);
  let best = Infinity;
  for (const a of near)
    for (const v of near) {
      const dx = Math.abs(a.x - v.x);
      if (a === v || Math.abs(a.z - v.z) > SCUFFLE.dz || dx < SCUFFLE.dx[0] || dx > SCUFFLE.dx[1]) continue;
      // the victim on the player's line; of the two beside it, the one nearer the middle of the road swings
      const d = Math.abs(v.x - p.x) * 4 + Math.abs(a.x) + (v.id < a.id ? 0.01 : 0);
      if (d >= best) continue;
      best = d;
      s.a = a.id;
      s.v = v.id;
    }
  if (s.a < 0) return;
  w.scuffle = s;
  const a = w.riders[s.a];
  const v = w.riders[s.v];
  a.atkSide = v.x >= a.x ? 1 : -1;
  a.aim = v.id;
  a.atkCd = Math.max(a.atkCd, SCUFFLE.wind + C.ATTACK.cooldown);
  a.vx = a.atkSide * SCUFFLE.lunge;
  s.land = w.tick + SCUFFLE.wind;
  w.events.push({
    type: 'swing',
    rider: a.id,
    side: a.atkSide,
    aim: v.id,
    windup: SCUFFLE.wind,
    power: 0,
  });
}
