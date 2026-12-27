// What a finished race counts beyond its pay, in its own chunk: the profile (S11, src/profileCount.ts), and
// S14's week, book and achievements. src/raceEnd.ts `raceOver` loads it when a race pays out and
// stores the save once it has run; a tab closed in between loses this one race from these counts and
// nothing else.

import type { World } from './sim/world';
import type { Save } from './meta';
import { weeklyMutator } from './sim/fun';
import * as L from './sim/ladder';
import { countRace } from './profileCount';
import { colOf, see } from './col';
import { weekRows } from './weekly';
import { scoreWeek, type WeekOutcome } from './weekPay';
import { unlock2, type Won } from './ach2';
import { bookCount } from './book';
import { dayMult } from './rewards';
import * as funnel from './funnel';
import { gameNow } from './clock';
import { trackRace } from './season';
import { backRace } from './welcome';

/** The profile's count of a cup race (src/profileCount.ts); absent for a side race. */
export type ProfCount = Parameters<typeof countRace>[1];

/** What the race met on the road, for the book. */
export function metIn(w: World): { r: string[]; w: string[]; h: string[] } {
  const r = new Set<string>();
  const wp = new Set<string>();
  const h = new Set<string>();
  for (const x of w.riders) {
    if (x.thug) r.add('thug');
    else if (x.id !== 0) r.add(x.boss ? 'boss' : x.name);
    if (x.boss) r.add(x.name);
    if (x.weapon) wp.add(x.weapon);
  }
  for (const p of w.pickups) wp.add(p.kind);
  for (const z of w.hazards) h.add(z.kind);
  if (w.slicks.some((s) => !s.cone && !s.bag) || wp.has('oil')) h.add('oil');
  if (w.slicks.some((s) => s.cone) || w.road.works.length) h.add('cones');
  if (w.cars.length) h.add('traffic');
  if (w.patrolCount > 0) h.add('patrol');
  return { r: [...r], w: [...wp], h: [...h] };
}

export interface TallyOut {
  week: WeekOutcome;
  won: Won[];
}

/** Count a finished race: the profile (cup races), the week, what was met, the lifetime counts, then S14's
 * achievements. Changes the save in place; the caller stores it. */
export function tallyRace(save: Save, w: World, falls: number, prof?: ProfCount, now = gameNow()): TallyOut {
  if (prof) countRace(save.prof, prof);
  const c = colOf(save, now);
  const met = metIn(w);
  see(c, 'r', met.r);
  see(c, 'w', met.w);
  see(c, 'h', met.h);
  if (w.mutator) see(c, 't', [w.mutator]);
  const place = w.player.place;
  c.n.near += w.flair.near;
  c.n.shoves += w.shoves;
  c.n.falls += falls;
  const mult = dayMult(L.stage(save.div, save.tier, save.endless).prize);
  const week = scoreWeek(
    c.wk,
    {
      cup: !!prof,
      place,
      kos: w.kos,
      shoves: w.shoves,
      near: w.flair.near,
      chain: w.flair.best,
      grudge: w.grudgeKos + w.revenge,
      pan: w.player.weapon === 'pan',
      boss: w.flair.bossPay > 0,
      theme: !prof && w.mutator !== null && w.mutator === weeklyMutator(now),
    },
    mult,
    save,
  );
  c.n.tasks += week.done.length;
  save.cash += week.cash;
  save.show += week.show;
  const won = unlock2(save, c, bookCount(save, c));
  const doneN = weekRows(c.wk).filter((x) => x.done).length;
  for (const kind of week.done) funnel.event('week_done', { kind, done: doneN });
  if (week.prize || week.show)
    funnel.event('week_prize', { look: week.prize ? `${week.prize.k}${week.prize.i}` : 'show' });
  for (const a of won) funnel.event('ach2', { id: a.id });
  // T11: the progress track counts the race and any task finished since it last looked; the welcome back's
  // goal counts the race too, and pays when it is met
  trackRace(save, c, now);
  const back = backRace(save, now, mult);
  if (back) funnel.event('wb_goal', { cash: back });
  return { week, won };
}
