// G22: what the progress track (src/season.ts) gives for the lab, on top of what every tier gave before: crash data
// or cards of the ride in use, and with every fifth tier's show money a crate. Paid through the lab's ledger as
// `lobby.track`. Apart from season.ts because that one is read at every race and the ledger is not.

import type { Purse } from './lab/core/wallet';
import { give } from './lab/core/wallet';
import type { BoxKind, CardId } from './lab/core/state';
import type { Save } from './meta';
import { TIERS } from './season';

const CRATES: Readonly<Record<number, BoxKind>> = {
  5: 'paper',
  10: 'iron',
  15: 'paper',
  20: 'iron',
  25: 'iron',
  [TIERS]: 'safe',
};
export const TRACK_DATA = 60;
export const TRACK_CARDS = 3;

/** One tier's part for the lab. */
export type LabReward = { kind: 'crate'; box: BoxKind } | { kind: 'data'; n: number } | { kind: 'cards'; n: number };

/** What tier `n` (1..30) gives for the lab. */
export function labAt(n: number): LabReward {
  const box = CRATES[n];
  if (box) return { kind: 'crate', box };
  return (n % 5) % 2 ? { kind: 'data', n: TRACK_DATA } : { kind: 'cards', n: TRACK_CARDS };
}

/** What a claim of tiers `from + 1` to `to` gave the lab. */
export interface LabClaimed {
  data: number;
  cards: number;
  crates: number;
}

/** Pay the lab's part of tiers `from + 1` to `to`. The caller has moved the track on, and stores the save. */
export function payLab(save: Save, from: number, to: number): LabClaimed {
  const out: LabClaimed = { data: 0, cards: 0, crates: 0 };
  const boxes: Partial<Record<BoxKind, number>> = {};
  for (let n = from + 1; n <= Math.min(TIERS, to); n++) {
    const r = labAt(n);
    if (r.kind === 'crate') {
      boxes[r.box] = (boxes[r.box] ?? 0) + 1;
      out.crates++;
    } else out[r.kind] += r.n;
  }
  const ride: CardId = `r${save.garage.cur}`;
  const all: Purse = { data: out.data, cards: { [ride]: out.cards }, boxes };
  if (to > from) give(save, all, 'lobby.track');
  return out;
}
