// G14: the trophy room's rules (src/lab/core/dept.ts): every race is one more on its ride, its knockdowns go to
// the weapon in hand at the flag, a cup's end hangs a medal, and the feats are read off the save's own counts.
// Everything counts by itself; the one thing that waits for a tap is what an old career had coming.

import { bookCount } from '../../book';
import { type Col, colOf } from '../../col';
import { event } from '../../funnel';
import type { Save } from '../../meta';
import type { WeaponKind } from '../../sim/config';
import type { Finish, LabSave, Rules } from '../core/dept';
import { price } from '../core/price';
import { give } from '../core/wallet';
import { backMedals, cupMedal, type Medal } from './medals';
import { lastRace, mastered, medalled, points, put, type Room, read, standing, tiered } from './room';
import {
  ARMED,
  BACK_PAY,
  bonusAt,
  FEATS,
  type Level,
  levelOf,
  MASTER_CASH,
  RIDE_AT,
  reached,
  TROPHY_AT,
  WEAPON_AT,
  WEAPONS,
} from './table';

/** A ride or a weapon that went up a level. */
export type Master = { ride: number; lv: number } | { weapon: WeaponKind; lv: number };

/** What a race did in the room, for its row on the results card. */
export interface Note {
  master: Master[];
  /** What those paid. */
  cash: number;
  medal: Medal | null;
  /** Feats that went up a tier, and what the tier asked for. */
  feats: { id: string; n: number }[];
  /** The level now, the one before the race and how full the bar was. */
  now: Level;
  was: number;
  /** A trophy that came with the level: its number on the shelf, or -1. */
  trophy: number;
  /** The room opened on this race and has something waiting. */
  back: boolean;
}

/** What a tier of a feat asks for, "all" of the book spelled out. */
export const stepOf = (steps: readonly number[], tier: number, bookAll: number): number => steps[tier] || bookAll;

/** Where every feat stands on this save. */
export function counts(save: LabSave): { n: Record<string, number>; bookAll: number } {
  // `colOf` writes what it checked back onto what it is given: here that is not the save
  const c: Col = colOf({ col: save.col });
  const book = bookCount(save as Save, c);
  return { n: Object.fromEntries(FEATS.map((f) => [f.id, f.of(save as Save, c, book.n)])), bookAll: book.all };
}

/** Raise every feat to what the save shows now; the ones that went up. */
function raise(save: LabSave, r: Room): Note['feats'] {
  const { n, bookAll } = counts(save);
  const up: Note['feats'] = [];
  for (const f of FEATS) {
    const tier = reached(
      f.steps.map((_, i) => stepOf(f.steps, i, bookAll)),
      n[f.id],
    );
    if (tier <= r.feats[f.id]) continue;
    r.feats[f.id] = tier;
    up.push({ id: f.id, n: stepOf(f.steps, tier - 1, bookAll) });
  }
  return up;
}

/** One race on its ride, and its knockdowns each to the weapon it was made with (G18b: until then the race did not
 *  know, and all of them went to the one in hand at the line). The profile's count (`rode`) comes in on its own time: it may have been
 *  a race short when the old one was carried over, and is caught up with here. */
function count(r: Room, w: NonNullable<Finish['w']>, rode: number): Master[] {
  const up: Master[] = [];
  const ride = w.vehicle;
  if (r.rides[ride] !== undefined) {
    const lv = reached(RIDE_AT, r.rides[ride]);
    r.rides[ride] = Math.max(r.rides[ride] + 1, rode);
    const now = reached(RIDE_AT, r.rides[ride]);
    if (now > lv) up.push({ ride, lv: now });
  }
  for (const [k, n] of Object.entries(w.kosBy)) {
    const weapon = k as WeaponKind;
    const lv = reached(WEAPON_AT, r.weapons[weapon]);
    r.weapons[weapon] += n;
    const now = reached(WEAPON_AT, r.weapons[weapon]);
    if (now > lv) up.push({ weapon, lv: now });
  }
  return up;
}

function first(save: LabSave, races: number): void {
  const r = read(save);
  r.rides = r.rides.map((_, i) => save.prof.rode[i] ?? 0);
  const met = colOf({ col: save.col }).seen.w;
  const own = WEAPONS.filter((k) => met.includes(k));
  for (const k of own) r.weapons[k] = Math.floor((save.life.kos * ARMED) / own.length);
  backMedals(save, r);
  raise(save, r);
  r.last = lastRace(save);
  r.titles = save.titles;
  r.since = save.played;
  const master = mastered(r);
  // a career begun since the lab has no old races, and is paid in full
  const cash = Math.round(master * MASTER_CASH * (races ? BACK_PAY : 1));
  r.owe = cash ? { master, medals: medalled(r), feats: tiered(r), cash } : null;
  put(save, r);
}

/** Say so when the room's level went up. */
function grew(save: LabSave, r: Room, was: number): void {
  const { lv } = levelOf(points(r));
  if (lv > was) event('trophy_lv', { lv, pts: points(r), races: save.races });
}

function settle(save: LabSave, f: Finish): Note {
  const r = read(save);
  const back = r.since === save.played;
  const was = levelOf(points(r)).lv;
  const before = mastered(r);
  const master = f.w && !back ? count(r, f.w, save.prof.rode[f.w.vehicle] ?? 0) : [];
  const up = mastered(r) - before;
  const medal = cupMedal(save, r, f);
  const feats = raise(save, r);
  put(save, r);
  const now = levelOf(points(r));
  const cash = up ? price(save as Save, MASTER_CASH * up) : 0;
  if (cash) give(save as Save, { cash }, 'trophy.master');
  if (medal) event('trophy_medal', { ...medal, all: medalled(r), races: save.races });
  grew(save, r, was);
  const shelf = reached(TROPHY_AT, now.lv);
  const trophy = shelf > reached(TROPHY_AT, was) ? shelf - 1 : -1;
  return { master, cash, medal, feats, now, was, trophy, back: back && r.owe !== null };
}

/** The page is opened: what the book, the week or the wheel has counted since the last race. Whether there was any. */
export function catchUp(save: LabSave): boolean {
  const r = read(save);
  const was = levelOf(points(r)).lv;
  if (!raise(save, r).length) return false;
  put(save, r);
  grew(save, r, was);
  return true;
}

/** Take what the old career had coming. What it paid. */
export function claim(save: LabSave): number {
  const r = read(save);
  if (!r.owe) return 0;
  const { cash, ...of } = r.owe;
  const paid = price(save as Save, cash);
  r.owe = null;
  put(save, r);
  give(save as Save, { cash: paid }, 'trophy.back');
  event('trophy_back', { ...of, lv: levelOf(points(r)).lv, cash: paid, races: save.races });
  return paid;
}

export const rules: Rules = {
  first,
  settle,
  add: (save) => bonusAt(standing(save).lv),
  dot: (save) => (read(save).owe ? 1 : 0),
};
