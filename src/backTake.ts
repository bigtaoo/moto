// P05: the return page's button (src/view/backPage.ts), kept here in the flow layer: the view never writes the save.
// Each thing is paid by the rule that owns it, which pays it once, so a second tap finds nothing left.

import { type BackPlan, cashIn } from './back';
import * as funnel from './funnel';
import type { Last } from './lab/league/state';
import { storeSave, type Save } from './meta';
import { takeGift, tmrMult } from './tomorrow';
import { visit } from './welcome';

/** The lab's two takes (src/lab/lobby/back.ts), from whoever has them loaded. */
export interface LabTakes {
  takeIdle(save: Save, at: number, twice?: boolean): number;
  closeWeek(save: Save): Last | null;
}

/** What a tap paid. */
export interface Took {
  gift: number;
  back: number;
  show: number;
  idle: number;
  week: Last | null;
}

/** Nothing to show today: the day noted, a stale gift dropped. */
export function noteDay(save: Save, now: number, day: number): void {
  takeGift(save, day);
  visit(save, now, tmrMult(save));
  storeSave(save);
}

/** The page is open. */
export function opened(p: BackPlan): void {
  funnel.event('back_page', {
    away: p.away,
    cash: cashIn(p),
    gift: p.gift ? 1 : 0,
    back: p.back ? 1 : 0,
    idle: p.purse ? 1 : 0,
    week: p.week ? 1 : 0,
  });
}

/**
 * Take what the page showed. `all`: its button. Without: the page was closed some other way, and only what would be
 * gone tomorrow is paid, the gift and the welcome back; the purse and the week wait in their departments. The gift is
 * the page's day's, so a midnight that passed over the open page costs nothing.
 */
export function takeBack(save: Save, p: BackPlan, all: boolean, lab: LabTakes | null): Took {
  const gift = takeGift(save, p.day)?.cash ?? 0;
  const wb = visit(save, p.now, tmrMult(save));
  if (wb) funnel.event('welcome_back', { away: wb.away, cash: wb.cash, show: wb.show });
  const took: Took = {
    gift,
    back: wb?.cash ?? 0,
    show: wb?.show ?? 0,
    idle: (all && p.purse && lab?.takeIdle(save, p.now)) || 0,
    week: (all && p.week && lab?.closeWeek(save)) || null,
  };
  storeSave(save);
  funnel.event('back_take', {
    all: all ? 1 : 0,
    cash: took.gift + took.back + took.idle,
    gift: took.gift,
    back: took.back,
    idle: took.idle,
    week: took.week?.place ?? 0,
  });
  return took;
}

/** The purse alone, doubled, after its ad: what it paid. The page goes on without it. */
export function takeTwice(save: Save, p: BackPlan, lab: LabTakes): number {
  const cash = p.purse ? lab.takeIdle(save, p.now, true) : 0;
  if (cash) p.purse = null;
  storeSave(save);
  return cash;
}
