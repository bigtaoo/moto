// The results screen itself (results.ts has its types and the stand-in the rest of the game holds): its own
// chunk since S13, fetched at race start with the garage's, so the first screen does not carry it.

import { icon } from './icons';
import type { Save } from '../meta';
import { t, ord, money } from '../i18n';
import { tl } from '../i18n/late';
import { garageButton } from './garage';
import { rollAt } from '../bill';
import { shiftOpen, type ShiftResult } from '../shift';
import type { FreeResult } from '../free';
import type { DailyRaceResult } from '../dailyRace';
import { shiftButton } from './resultBits';
import {
  dailyRaceHtml,
  freeHtml,
  shiftHtml,
  type DailyRaceActions,
  type FreeActions,
  type ShiftActions,
} from './sideResults';
import { NEW, againLabel, routeHtml, more } from './resultBill';
import { Beats } from './resultBeat';
import { MOTION } from './motion';
import { sfx } from './audio';
import { addDare } from './dareCard';
import { load } from '../lazy';
import { eventHtml, type EventResult, type EventActions } from './eventResults';
import { addDay, addTomorrow } from './dayBits';
import { backCode } from './liveSlot';
import type { DayOut } from '../tomorrow';
import { addLab } from './labBits';
import { ARM_MS } from './arm';
import { AutoNext } from './autoNext';
import '../style.road.css';

import type { RaceResult, ResultActions } from './results';

/** U03: the money plate's figure counts up this long (calm motion: it is just there). */
const ROLL_MS = 600;

export class ResultsScreen {
  private shownAt = 0;
  private again: (() => void) | null = null;

  /** S05: a pill at the bottom of the screen while the card runs on below it. */
  private readonly hint: HTMLElement;
  /** S09: the achievements and unlocks, one beat each, over the card. */
  private readonly beats: Beats;
  /** The race whose total last counted up, and to what: a redraw does not count it again. */
  private rolled: { res: RaceResult; to: number } | null = null;
  private roll = 0;
  /** The result whose fireworks already went up (S13). */
  private boomed: RaceResult | null = null;
  /** S19: the cup card's countdown to the next race; it waits while the total counts up and under a page, and
   *  does not run out while a beat is up. */
  private readonly auto: AutoNext;
  private rollEnd = 0;
  private races = 0;

  constructor(private readonly el: HTMLElement) {
    this.hint = el.appendChild(document.createElement('div'));
    this.hint.className = 'scrollhint';
    this.beats = new Beats(el);
    this.auto = new AutoNext(
      // §3.3.177: nor while a page stands over the card (a friend's challenge, read without a tap)
      () => !this.open || performance.now() < this.rollEnd || !!document.querySelector('.overlay.subpage'),
      () => this.beats.busy,
      () => this.again?.(),
      () => this.races,
    );
    const fit = () => this.fit();
    el.addEventListener('scroll', fit, { passive: true });
    el.addEventListener('toggle', fit, true); // the details fold opening or closing
    window.addEventListener('resize', fit);
    // the card can change height with no scroll or resize (a late font, a redraw): the hint follows it
    if (typeof ResizeObserver !== 'undefined')
      new ResizeObserver(fit).observe(el.querySelector('.card') as HTMLElement);
  }

  /** Whether there is more of the card under the screen's bottom edge, shown by the hint. */
  private fit(): void {
    const el = this.el;
    el.classList.toggle('more-below', this.open && el.scrollHeight - el.clientHeight - el.scrollTop > 8);
  }

  private reveal(): void {
    this.hint.innerHTML = `${icon('up')} ${tl('moreBelow')}`;
    // a new card starts at its top; a redraw after a purchase keeps the place the player scrolled to
    if (!this.open) this.el.scrollTop = 0;
    this.el.classList.remove('hidden');
    this.fit();
  }

  get open(): boolean {
    return !this.el.classList.contains('hidden');
  }

  private get armed(): boolean {
    return performance.now() - this.shownAt >= ARM_MS;
  }

  hide(): void {
    this.el.classList.add('hidden');
    this.again = null;
    this.auto.drop();
    this.beats.clear();
    cancelAnimationFrame(this.roll);
  }

  /** Enter or Space: the main button, once the screen can be read. True if it went on. */
  continue(): boolean {
    if (!this.open || !this.armed || !this.again) return false;
    this.again();
    return true;
  }

  /** The card's lines about the day, and from the session's third race the way to see what waits tomorrow (P05). */
  private addDay(card: HTMLElement, d: DayOut | undefined, save: Save): void {
    addDay(card, d);
    addTomorrow(card, d, () => {
      if (!this.armed) return;
      this.auto.drop(); // a tap has stopped it already; a screen reader's click comes without one
      const drawn = card.firstElementChild;
      void backCode(true).then((m) =>
        m?.ahead(save, this.el.parentElement ?? this.el, () => this.open && card.firstElementChild === drawn),
      );
    });
  }

  /** A finished security shift. */
  showShift(r: ShiftResult, save: Save, on: ShiftActions): void {
    this.shownAt = performance.now();
    const card = this.el.querySelector('.card') as HTMLElement;
    this.el.classList.remove('road');
    card.innerHTML = shiftHtml(r, save);
    this.addDay(card, r.day, save);
    void addLab(card, r.lab);
    const guard = (f: () => void) => () => {
      if (this.armed) f();
    };
    this.again = on.again;
    (card.querySelector('.again') as HTMLButtonElement).onclick = guard(on.again);
    (card.querySelector('.shiftgo') as HTMLButtonElement).onclick = guard(on.shift);
    (card.querySelector('.home') as HTMLButtonElement).onclick = guard(on.home);
    this.reveal();
  }

  /** A finished free race. */
  showFree(r: FreeResult, save: Save, on: FreeActions): void {
    this.shownAt = performance.now();
    const card = this.el.querySelector('.card') as HTMLElement;
    const can = save.cash >= r.stake;
    this.el.classList.remove('road');
    card.innerHTML = freeHtml(r, save, can);
    this.addDay(card, r.day, save);
    void addLab(card, r.lab);
    addDare(card, r.name);
    const guard = (f: () => void) => () => {
      if (this.armed) f();
    };
    this.again = can ? on.again : on.pick;
    (card.querySelector('.again') as HTMLButtonElement).onclick = guard(on.again);
    (card.querySelector('.freego') as HTMLButtonElement).onclick = guard(on.pick);
    (card.querySelector('.home') as HTMLButtonElement).onclick = guard(on.home);
    this.reveal();
  }

  /** A finished daily challenge. */
  showDailyRace(r: DailyRaceResult, save: Save, on: DailyRaceActions): void {
    this.shownAt = performance.now();
    const card = this.el.querySelector('.card') as HTMLElement;
    this.el.classList.remove('road');
    card.innerHTML = dailyRaceHtml(r, save);
    this.addDay(card, r.day, save);
    void addLab(card, r.lab);
    addDare(card, r.name);
    const guard = (f: () => void) => () => {
      if (this.armed) f();
    };
    this.again = on.again;
    (card.querySelector('.again') as HTMLButtonElement).onclick = guard(on.again);
    (card.querySelector('.home') as HTMLButtonElement).onclick = guard(on.home);
    this.reveal();
  }

  /** T11: a finished event run (src/eventRace.ts). */
  showEvent(r: EventResult, save: Save, on: EventActions): void {
    this.shownAt = performance.now();
    const card = this.el.querySelector('.card') as HTMLElement;
    this.el.classList.remove('road');
    card.innerHTML = eventHtml(r, save);
    this.addDay(card, r.day, save);
    void addLab(card, r.lab);
    const guard = (f: () => void) => () => {
      if (this.armed) f();
    };
    this.again = r.on ? on.again : on.home;
    const again = card.querySelector<HTMLButtonElement>('.again');
    if (again) again.onclick = guard(on.again);
    (card.querySelector('.home') as HTMLButtonElement).onclick = guard(on.home);
    this.reveal();
  }

  /** Show (or redraw, after a purchase) the screen; a redraw keeps the time it came up. */
  show(res: RaceResult, save: Save, on: ResultActions): void {
    if (!this.open) this.shownAt = performance.now();
    const card = this.el.querySelector('.card') as HTMLElement;
    const d = res.daily;
    // a new player's first results are just the race: the day's challenges and the way back to the title
    // come in from the 2nd (save.races counts this race already)
    const n = save.races;
    // U03 (§3.3.151): no board -- the place on a diamond sign on its pole, the money plate beside it (the
    // fold's handle), the cup's route sign, the main button and one row of plates: the ad's double, the
    // garage, tomorrow's gift and the day's races (addDay). Everything else is in the fold.
    const p = res.place;
    const extra = `<div class="sub">${tl('dRaceTime', { n: res.time.toFixed(1) })}</div><div class="cashline">${t('cash')} <b>${money(save.cash)}</b>${save.show ? ` <em>${tl('showCash')} <b>${money(save.show)}</b></em>` : ''}</div><div class="tiles">${shiftOpen(save) ? shiftButton(save, 'shift shiftgo') : ''}${n >= NEW.home ? `<button class="shift home">${tl('toMenu')}</button>` : ''}</div>`;
    card.innerHTML = `<div class="head"><div class="post ${p < 4 ? `p${p}` : 'low'}"><div class="dia"><span>${t('place', { o: ord(p) }).replace(/\d+(st|nd|rd|th|re|e|\.º|º|\.|-е)?/, '<b>$&</b>')}</span></div></div>${more(res, d, n, extra)}</div><div class="side">${routeHtml(res.league)}<button class="primary again">${againLabel(res.league)}</button><div class="dayrow">${n >= NEW.double && res.double > 0 && !res.doubled ? `<button class="double"><span>${icon('play')} ${tl('double', { n: res.double })}</span><small>${tl('watchAd')}</small></button>` : ''}${garageButton(save)}</div></div>`;
    this.el.classList.add('road');
    this.addDay(card, res.day, save);
    void addLab(card, res.lab);
    const guard = (f: () => void) => () => {
      if (this.armed) f();
    };
    (card.querySelector('.garagego') as HTMLButtonElement).onclick = guard(on.garage);
    this.again = on.again;
    const btn = card.querySelector('.again') as HTMLButtonElement;
    btn.onclick = guard(on.again);
    const sh = card.querySelector<HTMLButtonElement>('.shiftgo');
    if (sh) sh.onclick = guard(on.shift);
    const hm = card.querySelector<HTMLButtonElement>('.home');
    if (hm) hm.onclick = guard(on.home);
    const dbl = card.querySelector<HTMLButtonElement>('.double');
    if (dbl)
      dbl.onclick = guard(() => {
        dbl.disabled = true;
        on.double();
      });
    this.beats.mount(card);
    this.reveal();
    // S13: the fireworks rental goes up once per race, not again on every redraw; its own small chunk
    if (res.pit?.fx && this.boomed !== res) {
      this.boomed = res;
      void load('fireworks', () => import('./fireworks'), { loud: false }).then((m) =>
        m?.fireworks(this.el.parentElement ?? this.el),
      );
    }
    const wait = this.count(res, card);
    this.beats.tell(res, wait);
    // S19: after the total, and not before the beats are told, the next race starts by itself unless the player
    // touches anything
    this.rollEnd = performance.now() + wait;
    this.races = save.races;
    this.auto.arm(res, btn);
  }

  /**
   * Count the race's total up to what it paid: from nothing when the card is new, from the old total after
   * the ad doubled it, not at all on a plain redraw. The coin sounds when it lands. How long it will take.
   */
  private count(res: RaceResult, card: HTMLElement): number {
    const from = this.rolled?.res === res ? this.rolled.to : 0;
    const to = res.earned;
    this.rolled = { res, to };
    cancelAnimationFrame(this.roll);
    const b = card.querySelector<HTMLElement>('.earn > b');
    if (!b || from === to) return 0;
    if (MOTION.calm) {
      sfx.coin();
      return 0;
    }
    const t0 = performance.now();
    const step = () => {
      const ms = performance.now() - t0;
      b.textContent = money(rollAt(from, to, ms, ROLL_MS));
      if (ms < ROLL_MS) this.roll = requestAnimationFrame(step);
      else sfx.coin();
    };
    step();
    return ROLL_MS;
  }
}
