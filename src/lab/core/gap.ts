// G03: how far the player is behind what the next cup asks for, and what closes it soonest: the row on the
// results card (src/view/lab/gapRow.ts). Pure, so the card can be drawn as often as it likes.

import type { Save } from '../../meta';
import { deptOn } from '../../remote';
import type { Adds, DeptId, RaceKind, Step } from './dept';
import { total } from './build';
import { asked, power, powerOf } from './power';
import { classOf } from './price';
import type { Lab } from './run';
import { coreOf, type CardId } from './state';
import type { Purse } from './wallet';

export interface Way {
  id: DeptId;
  step: Step;
  /** The player's power once it is bought. */
  after: number;
  /** The part of its price the player has not got: 0 is affordable. */
  short: number;
}

export interface Gap {
  power: number;
  asked: number;
  /** The cheapest upgrades that raise power, three at most: those in reach first, then the least short. None, with
   *  nothing on sale that does: the card says nothing then, and telemetry still does (§3.3.219). */
  ways: Way[];
}

/** Behind by a fifth, a rival takes the player down in one hit or two (docs/养成系统方案.md §4.3). The line is there
 *  a little before that: a legend season met with nothing bought is at 0.83 (R10), and it is who it is for. */
const BEHIND = 0.85;
const WAYS = 3;
/** The career's races; in the others power counts for nothing and is not spoken of. */
const CAREER: readonly RaceKind[] = ['cup', 'shift'];

/** The largest part missing of anything a price asks for. */
export function shortOf(save: Save, p: Purse): number {
  const c = coreOf(save);
  const miss = (have: number, need: number | undefined) => (need && need > have ? 1 - have / need : 0);
  const cards = Object.entries(p.cards ?? {}) as [CardId, number][];
  return Math.max(
    miss(save.cash, p.cash),
    miss(c.data, p.data),
    ...cards.map(([id, n]) => miss(c.cards[id] ?? 0, n)),
    p.gear?.length ? 1 : 0,
  );
}

/** Every step on sale that raises power: those in reach first, then the least short; the cheapest of each first. */
export function waysOf(lab: Lab, save: Save, now: number): Way[] {
  // every department is asked once, not again for each step (X06)
  const adds: Adds[] = lab.adds(save, now).map((a) => a.add);
  const cls = classOf(save);
  const mine = powerOf(total(adds), cls);
  return lab
    .steps(save, now)
    .filter(({ id, step }) => step.open && deptOn(id)) // P13: nothing to spend on behind a door that is switched off
    .map(({ id, step }): Way => {
      return {
        id,
        step,
        after: powerOf(total([...adds, step.add ?? {}]), cls),
        short: shortOf(save, step.cost),
      };
    })
    .filter((w) => w.after > mine)
    .sort(
      (a, b) =>
        a.short - b.short ||
        (a.step.cost.cash ?? 0) - (b.step.cost.cash ?? 0) ||
        (a.step.cost.data ?? 0) - (b.step.cost.data ?? 0),
    );
}

/** The gap after a race of `kind`, or null when there is none to speak of. */
export function gapOf(lab: Lab, save: Save, kind: RaceKind, now: number): Gap | null {
  const need = CAREER.includes(kind) ? asked(lab, save) : null;
  if (need === null) return null;
  const mine = power(lab, save, now);
  if (mine >= need * BEHIND) return null;
  return { power: mine, asked: need, ways: waysOf(lab, save, now).slice(0, WAYS) };
}
