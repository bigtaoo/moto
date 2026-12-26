// G08: the sponsors' rules (src/lab/core/dept.ts): every race moves the contracts on, and one that is done pays by
// itself, there and then. The one thing that waits to be picked up is the idle money.

import { gameNow } from '../../clock';
import { event } from '../../funnel';
import type { Look } from '../../wardrobe';
import type { Finish, LabSave, Rules } from '../core/dept';
import { classOf } from '../core/price';
import { lab } from '../core/run';
import { boardAt, fill, putBoard, swap } from './board';
import { fillPurse, healPurse, purse, takePurse } from './idle';
import { dress, type Paid, pay } from './pay';
import { doneBy, rec } from './record';
import { BACK, type Counts, type Deal, goalOf, repAt, signedAt, starters, stepOf } from './terms';

/** A contract this race finished. */
export interface Done {
  deal: Deal;
  paid: Paid;
  /** Reputation with its sponsor now, and whether this contract raised it. */
  lv: number;
  up: boolean;
}
/** What a race did, for its row on the results card. */
export interface Note {
  done: Done[];
  /** The contract nearest its end of those this race moved on. */
  best: Deal | null;
  looks: Look[];
}

/** What the race did, from where src/raceTally.ts counts it for the week, plus the falls and the ride. Null: a
 *  race without a world to read (the launch, online). */
export function countsOf(f: Finish): Counts | null {
  const w = f.w;
  if (!w) return null;
  return {
    cup: f.kind === 'cup',
    // on a security shift the player is not racing for a place
    place: f.kind === 'shift' ? 0 : w.player.place,
    kos: w.kos,
    shoves: w.shoves,
    near: w.flair.near,
    chain: w.flair.best,
    grudge: w.grudgeKos + w.revenge,
    pan: w.player.weapon === 'pan',
    falls: f.falls,
    ride: w.vehicle,
  };
}

/** Hours the other departments let the purse run on. */
export const idleMore = (save: LabSave, now: number): number => lab.sum(save, now).idle;

function settle(save: LabSave, f: Finish): Note {
  healPurse(save, f.now);
  const b = boardAt(save, f.now);
  const c = countsOf(f);
  const note: Note = { done: [], best: null, looks: [] };
  if (c) {
    const done = doneBy(save);
    const kept: Deal[] = [];
    for (const d of b.deals) {
      const step = stepOf(d, c);
      d.p = Math.min(goalOf(d), d.p + step);
      if (d.p < goalOf(d)) {
        kept.push(d);
        if (step && (!note.best || d.p / goalOf(d) > note.best.p / goalOf(note.best))) note.best = d;
        continue;
      }
      const was = repAt(done[d.s]).lv;
      done[d.s]++;
      const { lv } = repAt(done[d.s]);
      const n = done.reduce((a, x) => a + x, 0);
      const paid = pay(save, d, n);
      note.done.push({ deal: d, paid, lv, up: lv > was });
      event('deal_done', { k: d.k, s: d.s, lv, cash: paid.cash, n, races: save.races });
    }
    rec(save).done = done;
    b.deals = kept;
    fill(save, b);
  }
  putBoard(save, b);
  note.looks = dress(save);
  return note;
}

/** Empty the purse, from the lobby or the page, or as it stood at `now` (P05: the return page pays what it showed;
 *  what came in since stays in it). What it paid. */
export function take(save: LabSave, twice = false, now = gameNow()): number {
  const more = idleMore(save, now);
  const { hours } = purse(save, now, more);
  const cash = takePurse(save, now, more, twice);
  if (cash) event('idle_take', { cash, h: Math.round(hours * 10) / 10, x2: twice ? 1 : 0, races: save.races });
  return cash;
}

/** Swap a contract, from the page. */
export const swapDeal = (save: LabSave, k: Deal['k'], free = false): boolean => swap(save, gameNow(), k, free);

export const rules: Rules = {
  first(save, races) {
    const r = rec(save);
    fillPurse(save, gameNow());
    // an old career is known to the sponsors already: reputation, no money
    const done = doneBy(save).fill(0);
    const signed = signedAt(classOf(save));
    const back = Math.min(BACK.most, Math.floor(races / BACK.races));
    for (let i = 0; i < back; i++) done[signed[i % signed.length]]++;
    r.done = done;
    r.deals = starters();
  },
  settle,
  dot: (save, now) => (purse(save, now, idleMore(save, now)).full ? 1 : 0),
};
