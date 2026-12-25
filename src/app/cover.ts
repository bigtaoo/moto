import { t } from '../i18n';
import { tl } from '../i18n/late';

/**
 * §3.3.166: a race is built in about 100-250 ms on a phone (the road, the scenery, the riders' meshes). It
 * ran inside the tap, so the button stood still, its sound waited and the card hung on until the race was
 * there. Now the tap draws a dark cover over the screen at once, the build runs after that frame is
 * painted, and the cover fades off the new race (style.css `#app.cut`). A hidden page runs no frames: the
 * timer builds it anyway. A second tap in between does nothing.
 */
export class Cover {
  constructor(private readonly app: HTMLElement) {}

  /** Run `f` behind the cover: after it is painted, and (§3.3.209) after `wait` has settled, either way. The
   *  one who makes the wait bounds it (src/app/overScreens.ts `rules`). */
  cut(f: () => void, wait: Promise<void> | null = null): void {
    const { app } = this;
    const c = app.classList;
    if (c.contains('cut')) return;
    // X02: a wait says what it is for, after a moment, with a ring that turns (src/style.css `data-wait`)
    if (wait) app.dataset.wait = tl('labWait') || t('lab');
    c.add('cut');
    let left = wait ? 2 : 1; // what is still to come: the paint, the wait
    const go = () => {
      if (--left) return;
      app.inert = false;
      try {
        f();
      } finally {
        c.remove('cut');
        if (wait) delete app.dataset.wait;
      }
    };
    let timer = 0;
    const drawn = () => {
      if (!timer) return; // the frame and the timer both came
      clearTimeout(timer);
      timer = 0;
      go();
    };
    timer = +setTimeout(drawn, 250);
    requestAnimationFrame(() => setTimeout(drawn));
    app.inert = !!wait; // the cover lets taps through, and this one may stand for seconds
    wait?.then(go, go);
  }
}
