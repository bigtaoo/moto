// S15 (§3.3.112): the ghost's chunk. Loaded once the free race and the daily are open (src/app/race.ts),
// it fills `ghostHook` in: a free race or daily run that has a ghost of the same road gets one riding
// beside it, and one that beats the ghost (or has none) is kept as the next.
//
// The ghost is not in the world. It is a second, read-only World, played back from the kept race's input
// (src/sim/replay.ts) a tick for every tick the real one steps, and only its player is drawn. Nothing in it
// touches the real race: no collision, no events, no sound.

import { Playback } from '../sim/replay';
import { ghostHook, type GhostRide, type RaceRun } from './race';
import { ghostStore, slotOf, sameRoad, trackOf } from '../ghostStore';
import { finTicks, toGhost, toReplay } from '../ghostCode';
import { dareCode, ghostNews, type News } from '../challenge';
import { dailyScore, dailyOpts } from '../dailyDay';
import { GhostView } from '../view/ghostView';
import { netGhost } from '../netGhost';
import { today } from '../daily';
import type { World } from '../sim/world';

/** Ticks the ghost may make up in one of the real race's: past that it catches up over the next few. */
const CATCH_UP = 4;

export class GhostRun implements GhostRide {
  private readonly pb: Playback;
  private readonly view: GhostView;

  constructor(run: RaceRun, g: ReturnType<typeof toReplay>) {
    this.pb = new Playback(g);
    const me = run.view.riders[0]; // the player's own colours, on the ride the ghost was set on
    this.view = new GhostView(run.view, me.body, me.ride, g.opts.vehicle ?? 0);
  }

  get world(): World {
    return this.pb.world;
  }

  /** Up to the real race's tick (the countdown included, so the two leave the line together). */
  tick(w: World): void {
    for (let n = 0; n < CATCH_UP && !this.pb.done && this.pb.world.tick < w.tick; n++) {
      this.pb.step();
      this.pb.world.events.length = 0;
    }
  }

  frame(dt: number, alpha: number): void {
    this.view.update(this.pb.world, dt, alpha);
  }

  dispose(): void {
    this.view.dispose();
  }
}

// A free race is a new road each time (src/raceOpts.ts); one with a ghost is ridden on the ghost's, and one
// a friend dared the player to is ridden on the friend's. The daily is the day's road whatever happens.
ghostHook.road = (opts) => {
  const dare = ghostNews.dare;
  if (dare && !dare.daily && dare.div === trackOf(opts) && dare.tier === opts.tier && !opts.mutator) {
    opts.seed = dare.seed;
    return;
  }
  const st = ghostStore();
  const g = st.on ? st.peek(slotOf(opts, false)) : null;
  if (g && sameRoad(g.o, { ...opts, seed: g.o.seed })) opts.seed = g.o.seed;
};

/** T12: the score of the day's top run the daily now rides against, or null (its own ghost, or none). */
let chasing: number | null = null;

ghostHook.make = (run, opts, daily) => {
  chasing = null;
  const st = ghostStore();
  if (!st.on) return null;
  const slot = slotOf(opts, daily);
  const own = st.peek(slot);
  const g = own && sameRoad(own.o, opts) ? own : null;
  // the daily rides against one of the day's best runs when one has come back and beats the player's own;
  // what has not come back yet is not waited for (src/netGhost.ts)
  const top = daily ? netGhost.peek(dayOf(opts.seed)) : null;
  if (top && sameRoad(top.o, opts) && top.s > (g?.s ?? 0)) {
    try {
      const ride = new GhostRun(run, toReplay(top));
      chasing = top.s;
      return ride;
    } catch (e) {
      console.warn('top run could not be played', e);
    }
  }
  if (!g) return null;
  try {
    return new GhostRun(run, toReplay(st.take(slot) ?? g));
  } catch (e) {
    console.warn('ghost could not be played', e);
    return null;
  }
};

ghostHook.keep = (run, daily) => {
  const w = run.world;
  const rec = run.recorder.finish(w);
  const s = daily ? dailyScore(w, run.falls).total : finTicks(w);
  const st = ghostStore();
  const slot = slotOf(rec.opts, daily);
  const old = st.peek(slot);
  // a daily ghost is today's or nothing; a free stage's best stands whichever of its roads it was set on
  const was = old && (!daily || sameRoad(old.o, rec.opts)) ? old.s : null;
  const o = rec.opts;
  const dare = ghostNews.dare;
  const took =
    dare && dare.daily === daily && dare.div === trackOf(o) && dare.tier === o.tier
      ? daily
        ? dailyOpts(dare.seed).seed === o.seed
        : dare.seed === o.seed
      : false;
  const news: News = {
    daily,
    s,
    was,
    raced: run.ghost !== null,
    top: run.ghost !== null ? chasing : null,
    dare: took && dare ? { val: dare.val, beat: s > 0 && (daily ? s > dare.val : s < dare.val) } : null,
    code:
      s > 0
        ? dareCode({ daily, seed: daily ? dayOf(o.seed) : o.seed, div: trackOf(o), tier: o.tier ?? 0, val: s })
        : null,
  };
  ghostNews.last = news;
  if (news.dare?.beat) ghostNews.dare = null; // beaten: the next race on the stage is a road of its own
  chasing = null;
  if (s <= 0 || (was !== null && (daily ? s <= was : s >= was))) return;
  const g = toGhost(rec, s);
  if (!g) return;
  void st.put(slot, g);
  if (!daily) return;
  // the day's new best goes to the board, and the next run to chase is one above it
  netGhost.send(g);
  void netGhost.prefetch(dayOf(o.seed), s);
};

/** The day a daily seed is for: today, or one of the two before it (a run that began before midnight). */
function dayOf(seed: number): number {
  const d = today();
  for (let k = 0; k < 3; k++) if (dailyOpts(d - k).seed === seed) return d - k;
  return d;
}

// T12: start fetching today's run to chase as soon as the player's own best of the day is known
void ghostStore().ready.then(
  () => {
    const st = ghostStore();
    const d = today();
    const own = st.on ? st.peek(slotOf({}, true)) : null;
    void netGhost.prefetch(d, own && sameRoad(own.o, dailyOpts(d)) ? own.s : 0);
  },
  () => {},
);
