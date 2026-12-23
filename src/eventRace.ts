// T11 (§3.3.134): an event run is over. Scored as the daily is (src/dailyRace.ts `dailyScore`), settled on
// the week's event (src/events.ts), then the save, the tally, the event and the card -- as each of the side
// races in src/sideRaces.ts does. Its own chunk: src/sideRaces.ts loads it, so none of T11 is on the first
// screen.

import { dailyScore } from './dailyDay';
import { settleEvent, liveEvent, eventFree } from './events';
import { storeSave } from './meta';
import { labEnd, tallyLater } from './raceEnd';
import { dayMult } from './rewards';
import * as L from './sim/ladder';
import * as funnel from './funnel';
import { gameNow } from './clock';
import { dayOf } from './metrics';
import { raceDay } from './tomorrow';
import { submitEvent } from './eventBoard';
import { tl, type LateKey } from './i18n/late';
import type { World } from './sim/world';
import type { Free } from './free';
import type { SideCtx } from './sideRaces';

export function finishEvent(c: SideCtx, w: World, f: Free, falls: number): void {
  const ev = f.ev;
  if (!ev) return;
  const save = c.save;
  const now = gameNow();
  const score = dailyScore(w, falls);
  const mult = dayMult(L.stage(save.div, save.tier, save.endless).prize);
  const out = settleEvent(save, ev.w, score.total, now, mult);
  const day = raceDay(save, dayOf(now), 'event'); // S19
  storeSave(save);
  tallyLater(save, w, falls);
  const lab = labEnd(save, 'event', { w, falls, paid: out.cash });
  funnel.event('ev_end', {
    w: ev.w,
    score: score.total,
    place: score.place,
    best: out.best,
    goals: out.goals.length,
    cash: out.cash,
    show: out.show,
    pts: out.pts,
  });
  submitEvent(save);
  const live = liveEvent(now);
  const on = live !== null && live.w === ev.w;
  c.shown();
  c.results.showEvent({ score, out, id: ev.id, mut: f.mut ?? 'lowgrav', on, day, lab }, save, {
    again: () => {
      const e = liveEvent(gameNow());
      if (!e) return c.home();
      c.stake(eventFree(save, e, tl(`ev_${e.recipe.id}` as LateKey)));
      c.next('ev_end');
    },
    home: c.home,
  });
}
