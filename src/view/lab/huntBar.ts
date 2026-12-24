// G21: the hunt's bar over the road, in the race HUD's own rail (src/view/hud.ts) while a hunt lasts: who, how much of
// the bar is left, what has been knocked off so far; and the ninety seconds where the place stands in a race. It
// comes with the hunt's page, so the first screen carries none of it, and it draws itself from the world.

import '../../style.huntbar.css';
import { cue } from '../../cues';
import { num } from '../../i18n';
import type { Bar } from '../../lab/hunt/flow';
import { HUNT } from '../../sim/hunt';
import type { World } from '../../sim/world';

/** "1:07". The last part of a second still counts. */
export function clock(time: number): string {
  const s = Math.max(0, Math.ceil(HUNT.secs - Math.max(0, time)));
  return `${Math.floor(s / 60)}:${String(s % 60).padStart(2, '0')}`;
}

/** Seconds a hit's points stand beside the sum. */
const SHOWN = 0.9;

/** Put it up, full, for the boss `who`. It goes when it is told to, or with the race. */
export function huntBar(app: HTMLElement, who: string, hp: number): Bar {
  const hud = app.querySelector<HTMLElement>('#hud');
  if (!hud) return { watch: () => {}, off: () => {} };
  const time = document.createElement('div');
  time.className = 'hutime';
  const bar = document.createElement('div');
  bar.className = 'hubar';
  bar.innerHTML = '<i class="huleft"></i><b></b><em></em><span>0</span>';
  const [left, name, plus, sum] = [...bar.children] as HTMLElement[];
  name.textContent = who;
  time.textContent = clock(0);
  hud.classList.add('hunting');
  // both in the top row's markup: a phone on its side has the bar stand in the row (style.huntbar.css)
  hud.querySelector('.top')?.prepend(time);
  hud.querySelector('.top .hp')?.after(bar);

  let world: World | null = null;
  let on = true;
  let raced = false;
  let [score, bars, plusUntil, late] = [0, 0, -1, false];

  function draw(w: World): void {
    const h = w.hunt;
    if (!h) return;
    const c = clock(w.time);
    if (c !== time.textContent) time.textContent = c;
    if (!late && w.time >= HUNT.secs - 10) {
      late = true;
      time.classList.add('late');
    }
    if (h.score !== score) {
      plus.textContent = `+${num(h.score - score)}`;
      plusUntil = w.time + SHOWN;
      score = h.score;
      sum.textContent = num(score);
      left.style.transform = `scaleX(${(h.left / hp).toFixed(3)})`;
    } else if (plusUntil > 0 && w.time > plusUntil) {
      plusUntil = -1;
      plus.textContent = '';
    }
    if (h.bars !== bars) {
      bars = h.bars;
      bar.dataset.bars = `${bars % 3}`;
      cue('coin');
      // the class again, so that the next one flashes too
      bar.classList.remove('gone');
      void bar.offsetWidth;
      bar.classList.add('gone');
    }
  }
  function off(): void {
    on = false;
    time.remove();
    bar.remove();
    if (!hud?.querySelector('.hubar')) hud?.classList.remove('hunting');
  }
  function frame(): void {
    if (!on) return;
    const racing = app.classList.contains('racing');
    if (raced && !racing) return off(); // the race was left
    raced = racing;
    if (world) draw(world);
    requestAnimationFrame(frame);
  }
  requestAnimationFrame(frame);
  return {
    watch(w) {
      world = w;
    },
    off,
  };
}
