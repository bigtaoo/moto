// G21: a hunt from its page into the race and back, the way the league's races go (src/lab/league/flow.ts). The
// page's own chunk brings this and the race's bar in; how the result looks is handed in (`Show`).

import { gameNow } from '../../clock';
import { type Free, freeHook } from '../../free';
import { type Save, storeSave } from '../../meta';
import { dayOf } from '../../metrics';
import { labEnd, tallyLater } from '../../raceEnd';
import type { SideCtx } from '../../sideRaces';
import type { World } from '../../sim/world';
import { raceDay } from '../../tomorrow';
import type { Add } from '../core/dept';
import { lab, type LabEnd } from '../core/run';
import { huntOpts } from './ride';
import { type Done, finish } from './rules';
import { huntOf } from './state';
import { BAR, BOSSES, bossIn } from './table';

/** A run is over: `end` has the departments' rows, `home` leaves for the title. */
export type Show = (done: Done, end: Promise<LabEnd | null>, home: () => void) => void;

/** The bar over the road (src/view/lab/huntBar.ts). */
export interface Bar {
  watch(w: World): void;
  off(): void;
}

export interface On {
  /** The race's plate, and what hangs under it at the start. */
  name: string;
  rule: string;
  /** What the week's boss goes by. */
  who: string;
  /** Put the bar up, full. */
  bar(hp: number): Bar;
  show: Show;
}

const addsNow = (save: Save): Add[] => lab.adds(save, gameNow()).map((a) => a.add);

/** Ride the week's next run. False: the game is elsewhere. */
export function ride(save: Save, on: On): boolean {
  const { w: week, lv } = huntOf(save);
  const { who, div } = BOSSES[bossIn(week)];
  const foes: string[] = [];
  foes[who - 1] = on.who;
  // put up when the race is made, and gone once it is settled, so nothing is settled twice
  let bar: Bar | null = null;
  const over = (c: SideCtx, w: World, falls: number): void => {
    const h = w.hunt;
    if (!bar || !h) return c.home();
    bar.off();
    bar = null;
    const now = gameNow();
    const { score, bars, blows, bumps } = h;
    const done = finish(c.save, { w: week, lv, score, bars, blows, bumps, falls }, now);
    raceDay(c.save, dayOf(now), 'event');
    storeSave(c.save);
    tallyLater(c.save, w, falls);
    const end = labEnd(c.save, 'hunt', { w, falls, paid: done.cash });
    c.shown();
    on.show(done, end, c.home);
  };
  const f: Free = {
    div,
    tier: 0,
    stake: 0,
    rally: {
      name: on.name,
      rule: on.rule,
      foes,
      opts(s) {
        bar?.off();
        bar = on.bar(BAR);
        return huntOpts(s, huntOf(s), addsNow(s));
      },
      note(_, w) {
        bar?.watch(w);
        return false;
      },
      done: over,
      // the same run over: one that was not finished has not been ridden
      again: (c) => c.next('restart'),
    },
  };
  return !!freeHook.go?.(f);
}
