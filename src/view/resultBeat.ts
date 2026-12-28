// New achievements and new unlocks, each in a beat of its own over the results card (S09). They used to
// be one more line in the bill, the same size and colour as "KOs ×2". A beat is a banner that comes in after
// the total has counted up, stays a moment and goes; the next one follows. It stands on the blue route sign
// (§3.3.210): from the card's top edge it lay over the place and the sum. It never takes a tap: the card's
// buttons work under it the whole time.

import { icon } from './icons';
import { money } from '../i18n';
import { tl, type LateKey } from '../i18n/late';
import type { News } from '../unlocks';
import { GARAGE_TAB, sysName } from './sysNames';
import { rideName } from '../rideText';
import { sfx } from './audio';
import type { RaceResult } from './results';

/** How long each beat is up, in ms (style.results.css times its animation to it). */
export const BEAT_MS = 1900;

/** T06: a system's beat carries a line on what it is for, and stays up long enough to read it. */
export const BEAT_LONG_MS = 3400;

interface Beat {
  label: string;
  name: string;
  pay?: number;
  tip?: string;
}

const told = (n: News): Beat =>
  n.kind === 'ride'
    ? { label: tl('beatGarage'), name: `${icon('wrench')} ${rideName(n.v)}` }
    : {
        label: GARAGE_TAB.includes(n.sys) ? tl('beatGarage') : tl('beatUnlock'),
        name: sysName(n.sys),
        tip: tl(`tip_${n.sys}` as LateKey),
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

  /** The card was drawn afresh (which took the banner out with the rest): put the banner back on its route sign. */
  mount(card: HTMLElement): void {
    (card.querySelector('.route') ?? card).append(this.box);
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
      this.queue.push({ label: tl('beatAch'), name: `${icon('star')} ${tl(`a_${a.id}` as LateKey)}`, pay: a.pay });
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
    this.box.innerHTML = `<small>${b.label}</small><b>${b.name}</b>${b.pay ? `<em>+${money(b.pay)}</em>` : ''}${b.tip ? `<i>${b.tip}</i>` : ''}`;
    // restart the animation for each beat
    this.box.classList.remove('on');
    this.box.classList.toggle('long', !!b.tip);
    void this.box.offsetWidth;
    this.box.classList.add('on');
    sfx.pickup();
    this.timer = window.setTimeout(
      () => {
        this.queue.shift();
        this.next();
      },
      b.tip ? BEAT_LONG_MS : BEAT_MS,
    );
  }

  /** S19: a beat is up or waiting to come (the next race's countdown does not run out meanwhile). */
  get busy(): boolean {
    return this.running;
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
