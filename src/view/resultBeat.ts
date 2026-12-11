// New achievements and new unlocks, each in a beat of its own over the results card (S09). They used to
// be one more line in the bill, the same size and colour as "KOs ×2". A beat is a banner on the card's top
// edge, over the bill (in landscape the bill's half, not the buttons'), that comes in after the total has
// counted up, stays a moment and goes; the next one follows. It never takes a tap: the card's buttons work
// under it the whole time.

import { icon } from './icons';
import { t, money, type Key } from '../i18n';
import { tl } from '../i18n/late';
import type { News } from '../unlocks';
import { rideName } from './garage';
import { sfx } from './audio';
import type { RaceResult } from './results';

/** How long each beat is up, in ms (style.results.css times its animation to it). */
export const BEAT_MS = 1900;

interface Beat {
  label: string;
  name: string;
  pay?: number;
}

const told = (n: News): Beat =>
  n.kind === 'shift'
    ? { label: tl('beatUnlock'), name: `${icon('target')} ${t('shiftGo')}` }
    : {
        label: tl('beatGarage'),
        name: `${icon('wrench')} ${n.kind === 'ride' ? rideName(n.v) : t(n.kind)}`,
      };

export class Beats {
  private readonly box: HTMLElement;
  private queue: Beat[] = [];
  private timer = 0;
  private running = false;
  /** The race the beats are about, and how many of its achievements and news have been told. */
  private about: RaceResult | null = null;
  private achTold = 0;

  constructor(el: HTMLElement) {
    this.box = el.appendChild(document.createElement('div'));
    this.box.className = 'beat';
    this.box.setAttribute('aria-live', 'polite');
  }

  /** The card was drawn afresh (which took the banner out with the rest): put the banner back on it. */
  mount(card: HTMLElement): void {
    card.prepend(this.box);
  }

  /**
   * Tell what `res` won or opened that has not been told yet, starting `wait` ms from now. Achievements a
   * purchase in the garage won are pushed onto `res.ach` after the card first showed, and are told when
   * the card comes back.
   */
  tell(res: RaceResult, wait: number): void {
    const fresh = this.about !== res;
    if (fresh) {
      this.about = res;
      this.achTold = 0;
      this.queue = [];
    }
    // the achievements first: they paid, and a player who taps on early should still meet them
    for (const a of res.ach.slice(this.achTold))
      this.queue.push({ label: tl('beatAch'), name: `${icon('star')} ${t(`a_${a.id}` as Key)}`, pay: a.pay });
    this.achTold = res.ach.length;
    if (fresh) this.queue.push(...res.news.map(told));
    if (this.running || !this.queue.length) return;
    this.running = true;
    this.timer = window.setTimeout(() => this.next(), wait);
  }

  private next(): void {
    const b = this.queue[0];
    if (!b) {
      this.running = false;
      this.box.classList.remove('on');
      return;
    }
    this.box.innerHTML = `<small>${b.label}</small><b>${b.name}</b>${b.pay ? `<em>+${money(b.pay)}</em>` : ''}`;
    // restart the animation for each beat
    this.box.classList.remove('on');
    void this.box.offsetWidth;
    this.box.classList.add('on');
    sfx.pickup();
    this.timer = window.setTimeout(() => {
      this.queue.shift();
      this.next();
    }, BEAT_MS);
  }

  /** The card closed (for the garage, say): stop, and tell the rest when it is back. The beat that was up
   *  when it closed counts as told. */
  clear(): void {
    clearTimeout(this.timer);
    if (this.running && this.box.classList.contains('on')) this.queue.shift();
    this.running = false;
    this.box.classList.remove('on');
  }
}
