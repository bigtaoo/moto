// G05: how crates are earned and emptied (docs/养成系统方案.md §5.2). A cardboard one with the second race and with
// every third after it, an iron one for a cup's top three, a safe for a season's title; the other departments
// give theirs through the ledger. The page (src/view/lab/boxPage.ts) opens them.

import { event } from '../../funnel';
import type { Save } from '../../meta';
import { DIVISIONS } from '../../sim/ladder';
import type { Finish, Rules } from '../core/dept';
import { BOX_KINDS, type BoxKind, coreOf, hasPart } from '../core/state';
import { give, type Purse, takeBoxes } from '../core/wallet';
import { classOf } from '../core/price';
import { grantPieces } from '../gear/grant';
import { type Piece, roll, unpack } from '../gear/piece';
import { barestSlot } from '../gear/store';
import { type Bay, bayOf, newSeed, type Out } from './bay';
import { draw, type Env, rideCard, worth } from './draw';
import { BEST_FIRST, EVERY, SIDE_RACE, titleQuality } from './table';

export type Boxes = Partial<Record<BoxKind, number>>;

const total = (b: Boxes): number => BOX_KINDS.reduce((n, k) => n + (b[k] ?? 0), 0);

/** Crates waiting, those in the ledger too. */
export const waiting = (save: Save): number =>
  hasPart(save, 'box') ? total(bayOf(save).have) + total(coreOf(save).boxes) : 0;

/** Bring in what the ledger holds. Whether there was any. */
export function collect(save: Save): boolean {
  const b = bayOf(save);
  const came = takeBoxes(save);
  for (const k of BOX_KINDS) b.have[k] += came[k] ?? 0;
  return total(came) > 0;
}

/** What the cup that ended with this race earns. The settled save says how it went: a champion or the top three
 *  moved up, or, in the last division, the gate of the next cup is up by one (src/career.ts). */
function cupBoxes(save: Save, f: Finish, b: Bay): Boxes {
  if (f.kind !== 'cup' || !f.w || save.cup.race !== 0) return {};
  const moved = save.div !== f.w.divIndex;
  const title = save.titles > b.titles || (moved && f.w.divIndex === DIVISIONS.length - 1);
  return title ? { iron: 1, safe: 1 } : moved || save.gate > 0 ? { iron: 1 } : {};
}

/** The piece of gear a title brings. Before the gear store opens nothing says which slot it should be for. */
function titlePiece(save: Save): Piece {
  const cls = classOf(save);
  return roll(cls, Math.random, { q: titleQuality(cls), slot: cls ? barestSlot(save) : undefined });
}

/** The crate on the bench, the best of those waiting first; null: there is none. True in `fresh`: it was opened
 *  just now, and the save has it only once it is stored. */
export function bench(save: Save, env: Env): { out: Out; fresh: boolean } | null {
  const b = bayOf(save);
  if (b.out) return { out: b.out, fresh: false };
  const kind = BEST_FIRST.find((k) => b.have[k] > 0);
  if (!kind) return null;
  b.out = { kind, things: draw(save, b, kind, env) };
  return { out: b.out, fresh: true };
}

/** Take thing `pick` of the crate on the bench, or all three (the ad's). What it paid, by thing; null: nothing is on
 *  the bench. The caller stores the save. */
export function take(save: Save, pick: number | 'all'): Purse[] | null {
  const b = bayOf(save);
  const { out, no } = b;
  const things = out && (pick === 'all' ? out.things : out.things.slice(pick, pick + 1));
  if (!out || !things?.length) return null;
  const paid = things.map((t) => {
    const p = worth(save, t);
    const { gear = [], ...rest } = p;
    const src = pick === 'all' ? 'box.ad' : 'box';
    if (gear.length)
      grantPieces(
        save,
        gear.map(unpack).filter((x): x is Piece => x !== null),
        src,
      );
    else give(save, rest, src);
    return p;
  });
  const cards = out.things.find((t) => t.is === 'cards');
  const mine = cards?.id === rideCard(save);
  // offered is enough, taken or not; one without cards says nothing about whose they are
  if (cards && out.kind === 'paper') b.dry = mine ? 0 : b.dry + 1;
  b.have[out.kind]--;
  b.no++;
  b.out = null;
  event('box_open', {
    kind: out.kind,
    no,
    pick: pick === 'all' ? 'all' : things[0].is,
    ...(cards && { id: cards.id, n: cards.n, mine: mine ? 1 : 0 }),
    left: total(b.have),
  });
  return paid;
}

/** Full races still to run for the next cardboard one, and how much of its way is behind. */
export function progress(save: Save): { left: number; done: number } {
  const { toward } = bayOf(save);
  return { left: Math.ceil(EVERY - toward), done: toward };
}

export const rules: Rules = {
  first(s) {
    const save = s as Save;
    const b = bayOf(save);
    b.seed = newSeed();
    b.since = save.played;
    give(save, { boxes: { paper: 1 } }, 'box');
    collect(save);
  },
  settle(s, f) {
    const save = s as Save;
    const b = bayOf(save);
    b.arm = f.w?.player.weapon ?? b.arm;
    const won = cupBoxes(save, f, b);
    // thousandths: a race outside the cup counts 0.6, as a rally stage does, and five of them are three
    const share = f.share === 0.5 ? SIDE_RACE : Math.max(0, f.share);
    if (b.since !== save.played) b.toward = Math.round((b.toward + share) * 1000) / 1000;
    b.since = -1;
    b.titles = save.titles;
    const paper = Math.floor(b.toward / EVERY);
    b.toward -= paper * EVERY;
    if (paper || won.iron) give(save, { boxes: { ...won, paper } }, 'box');
    if (won.safe) grantPieces(save, [titlePiece(save)], 'box.title');
    collect(save);
  },
  dot: (s) => waiting(s as Save),
};
