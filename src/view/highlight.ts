// The race's best moment, playing again on the race's view before the results (what counts as one, and
// how long it runs, is src/moments.ts's). Moved out of src/highlight.ts, as that file was called, in S02: it
// draws.

import * as C from '../sim/config';
import type { World } from '../sim/world';
import type { SimEvent } from '../sim/types';
import { Playback, type Replay } from '../sim/replay';
import type { RaceRun } from '../app/race';
import type { RaceView } from './scene';
import type { Hud } from './hud';
import { sfx } from './audio';
import { t } from '../i18n';
import { tl } from '../i18n/late';
import { HIGHLIGHT } from '../moments';
import * as funnel from '../funnel';

/** The highlight playing on the race's view; `done` is called once, when it ends or is skipped. */
export class Highlight {
  private readonly pb: Playback;
  private readonly from: number;
  private readonly to: number;
  private acc = 0;
  private playing = false;
  private over = false;
  private readonly tag: HTMLElement;
  private readonly view: RaceView;
  /** The race as it ended. */
  private readonly was: World;
  private readonly skip = (e: Event) => {
    e.preventDefault();
    this.end(true);
  };

  constructor(
    rep: Replay,
    race: RaceRun,
    private readonly hud: Hud,
    private readonly done: () => void,
  ) {
    const at = race.moments.tick;
    this.view = race.view;
    this.was = race.world;
    this.pb = new Playback(rep);
    this.from = Math.max(0, at - HIGHLIGHT.before);
    this.to = Math.min(rep.end, at + HIGHLIGHT.after);
    this.tag = document.createElement('div');
    this.tag.className = 'replaytag';
    this.tag.innerHTML = `<b>${t('replay')}</b><small>${tl('tapSkip')}</small>`;
    hud.root.classList.add('cine');
    hud.root.appendChild(this.tag);
    // on the next frame's input, so the tap or key that ended the race doesn't skip it
    setTimeout(() => {
      if (this.over) return;
      addEventListener('pointerdown', this.skip, true);
      addEventListener('keydown', this.skip, true);
    }, 250);
  }

  frame(dt: number): void {
    if (this.over) return;
    const w = this.pb.world;
    if (!this.playing) {
      // catching up, unseen, a slice per frame so the page stays live
      for (let n = 0; n < HIGHLIGHT.perFrame && w.tick < this.from; n++) {
        this.pb.step();
        w.events.length = 0;
      }
      if (w.tick < this.from) return;
      this.playing = true;
      this.view.rebind(w);
      this.view.cine = w.player.x > 0 ? -1 : 1; // from the wider side of the road
      this.tag.classList.add('on');
    }
    this.acc += dt * HIGHLIGHT.speed;
    while (this.acc >= C.DT && w.tick < this.to) {
      this.acc -= C.DT;
      this.pb.step();
      for (const e of w.events.splice(0)) this.show(e, w);
    }
    this.view.update(dt * HIGHLIGHT.speed, Math.min(1, this.acc / C.DT));
    if (w.tick >= this.to) this.end(false);
  }

  /** Back to the race as it ended (the results go over it). */
  end(skipped: boolean): void {
    if (this.over) return;
    this.over = true;
    removeEventListener('pointerdown', this.skip, true);
    removeEventListener('keydown', this.skip, true);
    this.tag.remove();
    this.hud.root.classList.remove('cine');
    this.view.cine = 0;
    this.view.rebind(this.was);
    funnel.event('highlight', { skipped });
    this.done();
  }

  /** What an event looks like in the replay: the bodies and the hits, no call-outs or pay. */
  private show(e: SimEvent, w: World): void {
    const v = this.view;
    switch (e.type) {
      case 'swing':
        v.riders[e.rider].swing(e.side, e.windup * C.DT);
        sfx.whoosh();
        break;
      case 'hit': {
        const r = w.riders[e.to];
        v.riders[e.to].hit(e.side, e.ko);
        v.fx.sparks(r.x - e.side * 0.3, 1.5, r.z, e.side, e.ko, Math.random);
        v.fx.pow(r.x - e.side * 0.35, 1.55, r.z, e.ko);
        sfx.thunk(e.ko);
        break;
      }
      case 'crash': {
        const r = w.riders[e.rider];
        v.riders[e.rider].setDown(true, e.vx < 0 ? -1 : 1);
        v.ragdolls[e.rider].throw(
          r.x,
          r.z,
          e.speed,
          e.vx,
          Math.random,
          e.cause === 'car' || e.cause === 'wrong' ? 1.45 : e.cause === 'wall' || e.cause === 'cones' ? 1.2 : 1,
        );
        if (e.arm) v.note(e); // G17: a weapon's own fall
        if (e.cause === 'cones') v.scatterCones(r.x, r.z);
        v.fx.dust(r.x, r.z, e.speed, Math.random);
        sfx.crash();
        break;
      }
      case 'recover':
        v.riders[e.rider].setDown(false);
        v.ragdolls[e.rider].hide();
        break;
      case 'bowl': {
        const r = w.riders[e.rider];
        v.fx.pow(r.x, 1.2, r.z, true);
        sfx.thunk(true);
        break;
      }
      case 'land':
        if (e.stomp >= 0) v.shake(0.3);
        break;
      default:
        break;
    }
  }
}
