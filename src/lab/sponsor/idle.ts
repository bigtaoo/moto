// G08: the money that comes in while the game is shut. The save keeps one moment, when the purse was last
// emptied (`at`, ms); what is in it is worked out from that and the time, and stored nowhere.
//
// The time is the game's (src/clock.ts), which never runs back by a few days. Emptying the purse sets `at` to
// now, so a clock pushed ahead pays one purse and leaves `at` ahead of the real day: until that comes round
// there is nothing. A clock that was years ahead and has been set right would leave it so for years, so past
// HEAL_DAYS the purse starts over -- a purse's hours from now, and one more each time it happens, so that
// going there and back again earns no more than the clock's furthest day would have.

import { HEAL_DAYS } from '../../clock';
import type { LabSave } from '../core/dept';
import { count } from '../core/state';
import { give } from '../core/wallet';
import { firstPrize, rec, reps } from './record';
import { IDLE, idlePay } from './terms';

const HOUR = 3_600_000;
const HEAL = HEAL_DAYS * 24 * HOUR;
/** Under this many hours there is nothing worth a tap, and under that nothing worth an ad. */
export const TAKE_FROM = 1 / 6;
export const DOUBLE_FROM = 1;

export interface Purse {
  /** Hours in it, and how many go in. */
  hours: number;
  cap: number;
  cash: number;
  full: boolean;
  /** Ms until it is full. */
  left: number;
}

const atOf = (save: LabSave): number | null => {
  const at = rec(save).at;
  return typeof at === 'number' && Number.isFinite(at) && at > 0 ? at : null;
};

/** The purse at `now`; `more`: hours the other departments add to it. Pure. */
export function purse(save: LabSave, now: number, more = 0): Purse {
  const cap = IDLE.hours + Math.max(0, more);
  // no moment on record: it starts filling at the next race
  const at = atOf(save) ?? now;
  const hours = Math.min(cap, Math.max(0, (now - at) / HOUR));
  return {
    hours,
    cap,
    cash: idlePay(firstPrize(save), hours, reps(save)),
    full: hours >= cap,
    left: Math.max(0, Math.min(at, now + HEAL) + cap * HOUR - now),
  };
}

/** Put the moment right where it cannot be meant: none, or far ahead of the clock. After every race. */
export function healPurse(save: LabSave, now: number): void {
  const r = rec(save);
  const at = atOf(save);
  if (at === null) r.at = now;
  else if (at > now + HEAL) {
    const n = (count(r.heals) ?? 0) + 1;
    r.heals = n;
    r.at = now + n * IDLE.hours * HOUR;
  }
}

/** Empty the purse. What it paid, 0 when there is too little in it. */
export function takePurse(save: LabSave, now: number, more = 0, twice = false): number {
  const p = purse(save, now, more);
  if (p.hours < TAKE_FROM || !p.cash) return 0;
  const cash = p.cash * (twice ? 2 : 1);
  rec(save).at = now;
  give(save, { cash }, twice ? 'sponsor.idle2' : 'sponsor.idle');
  return cash;
}

/** A full purse to begin with. */
export const fillPurse = (save: LabSave, now: number): void => {
  rec(save).at = now - IDLE.hours * HOUR;
};
