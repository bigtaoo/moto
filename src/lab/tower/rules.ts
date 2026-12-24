// G19: the crash tower's rules (docs/养成系统方案.md §6.3): which floors are open, and a floor finished. Nothing is
// given or taken before the flag, so a floor left half way, or a page closed on it, leaves the save as it was.
// The page (src/view/lab/towerPage.ts) only calls these; nothing here stores the save.

import { rebornPay } from '../../career';
import { event } from '../../funnel';
import type { Save } from '../../meta';
import { PRIZE } from '../../sim/config';
import * as L from '../../sim/ladder';
import { weekOf } from '../../weekly';
import { rideCard } from '../box/draw';
import { SPARE } from '../box/table';
import type { LabSave, Rules } from '../core/dept';
import { price } from '../core/price';
import type { BoxKind, CardId } from '../core/state';
import { give, type Source } from '../core/wallet';
import { grant } from '../gear/grant';
import type { Piece, Rng } from '../gear/piece';
import { room } from '../mods/stars';
import { type Floor, floorOf } from './floors';
import { judge, type Tally, type Verdict } from './judge';
import { bits, cleared, starsOf, type Tower, towerOf, weekly } from './run';
import * as T from './table';

/** What a floor pays a place, before the career's own class: the stage's purse at the floor's class. */
export const floorPay = (f: Pick<Floor, 'cls' | 'div' | 'tier'>, place: number): number =>
  Math.round((PRIZE[place - 1] ?? 0) * L.stage(f.div, f.tier).prize * rebornPay(f.cls) * T.PAY);

/** The floor to clear next: 1-200, then the week's (201-210); null: the week's ten are done too. */
export function nextFloor(t: Tower, week: number): number | null {
  if (cleared(t) < T.FLOORS) return cleared(t) + 1;
  const n = weekly(t, week);
  return n < T.WEEKLY ? T.FLOORS + n + 1 : null;
}

/** Whether floor `no` can be ridden: one cleared, for its stars, or the next. */
export const canRide = (t: Tower, no: number, week: number): boolean =>
  no >= 1 && Number.isInteger(no) && (no <= cleared(t) || no === nextFloor(t, week));

/** What a floor's first clear gives. */
export interface Prize {
  data: number;
  cards: number;
  gear: number;
  boxes: Partial<Record<BoxKind, number>>;
}
export function prizeOf(no: number): Prize {
  // the week's ten: cards on each, and the gear and the iron crate on the last
  const big = no > T.FLOORS ? no === T.FLOORS + T.WEEKLY : no % T.GEAR_EVERY === 0;
  return {
    data: T.DATA,
    cards: big ? 0 : T.CARDS,
    gear: big ? (no > T.FLOORS ? T.WEEK_GEAR : T.GEAR) : 0,
    boxes: big ? { iron: 1 } : {},
  };
}

/** The next star crate: how many stars it takes and what it is; null: all have been paid. */
export function nextCrate(t: Tower): { at: number; kind: BoxKind } | null {
  const at = (t.got + 1) * T.STAR_STEP;
  return at > T.FLOORS * 3 ? null : { at, kind: T.crateAt(at) };
}

/** Pay the star crates that are due. */
function crates(save: Save, t: Tower): BoxKind[] {
  const out: BoxKind[] = [];
  const have = starsOf(t);
  for (let c = nextCrate(t); c && c.at <= have; c = nextCrate(t)) {
    t.got++;
    out.push(c.kind);
    give(save, { boxes: { [c.kind]: 1 } }, 'tower.stars');
  }
  return out;
}

/** A floor that is over, for its card. */
export interface Done {
  f: Floor;
  v: Verdict;
  tally: Tally;
  place: number;
  /** The place's money. */
  cash: number;
  /** Cleared for the first time: the prize below is paid. */
  first: boolean;
  /** The floor's stars before and now, as bits. */
  was: number;
  now: number;
  data: number;
  cards: { id: CardId; n: number } | null;
  /** The money for cards that have nowhere to go. */
  spare: number;
  gear: Piece[];
  boxes: Partial<Record<BoxKind, number>>;
  /** Star crates that came due. */
  crates: BoxKind[];
}

/** Settle floor `no` of week `week`, the week it was set off in. Null: the save has it neither cleared nor next. */
export function finish(
  save: Save,
  e: { no: number; week: number; tally: Tally; place: number },
  rng: Rng = Math.random,
): Done | null {
  const t = towerOf(save);
  const { no, week, tally, place } = e;
  if (!canRide(t, no, week)) return null;
  const f = floorOf(no, week);
  const v = judge(f, tally, place);
  const cash = floorPay(f, place);
  if (cash) give(save, { cash }, 'tower.floor');
  const top = no > T.FLOORS;
  const was = top ? 0 : bits(t, no);
  const now = v.stars | was;
  const first = v.stars > 0 && !was;
  if (top && first) t.wk = { w: week, n: no - T.FLOORS };
  if (!top && now !== was) t.s = t.s.slice(0, no - 1) + now + t.s.slice(no);
  const done: Done = {
    f,
    v,
    tally,
    place,
    cash,
    first,
    was,
    now,
    data: 0,
    cards: null,
    spare: 0,
    gear: [],
    boxes: {},
    crates: [],
  };
  if (first) reward(save, done, rng);
  done.crates = crates(save, t);
  event('tower_floor', {
    no,
    kind: f.kind,
    ok: v.stars ? 1 : 0,
    first: first ? 1 : 0,
    stars: v.stars,
    place,
    falls: v.falls,
    downs: v.downs,
    total: starsOf(t),
  });
  return done;
}

function reward(save: Save, done: Done, rng: Rng): void {
  const src: Source = 'tower.clear';
  const p = prizeOf(done.f.no);
  if (p.cards) {
    // for the ride in use; what its last star does not need is money, as in a crate (src/lab/box/draw.ts)
    const id = rideCard(save);
    const n = Math.min(p.cards, room(save, id));
    if (n) done.cards = { id, n };
    done.spare = price(save, SPARE) * (p.cards - n);
  }
  done.data = p.data;
  done.boxes = p.boxes;
  give(
    save,
    { cash: done.spare, data: p.data, cards: done.cards ? { [done.cards.id]: done.cards.n } : {}, boxes: p.boxes },
    src,
  );
  if (p.gear) done.gear = grant(save, p.gear, done.f.cls, src, rng);
}

export const rules: Rules = {
  first(save: LabSave) {
    towerOf(save);
  },
  // the week's ten, once the top has been reached, until the first of them is cleared
  dot(save, now) {
    const t = towerOf(save);
    return cleared(t) === T.FLOORS && !weekly(t, weekOf(now)) ? 1 : 0;
  },
};
