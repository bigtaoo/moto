// The results screen: the race's pay, the nemesis, the cup table and the day's challenges -- what the race
// did, and nothing else. What cash buys moved to the garage (view/garage.ts) in 3.3.40; one button goes
// there. Taps count only once the screen has been up long enough to be seen, so a tap meant for the race
// doesn't skip it. S09: the bill shows its biggest lines and the rest is in the details (resultBill.ts),
// the total counts up, and new achievements and unlocks come in beats of their own (resultBeat.ts).

import { icon } from './icons';
import type { Save } from '../meta';
import type { CupEnd } from '../cup';
import type { FeudOutcome, Nemesis } from '../feud';
import type { DailyOutcome } from '../daily';
import type { Flair } from '../sim/flair';
import type { Mutator } from '../sim/fun';
import { t, ord, money } from '../i18n';
import { garageButton } from './garage';
import type { Unlocked } from '../rewards';
import type { News } from '../unlocks';
import { rollAt, ROLL_MS } from '../bill';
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
import { NEW, againLabel, billHtml, more } from './resultBill';
import { Beats } from './resultBeat';
import { MOTION } from './motion';
import { sfx } from './audio';

export interface League {
  /** The division this race was in. */
  div: string;
  /** Races of the cup run, this one included, and how many it has. */
  race: number;
  races: number;
  table: { name: string; pts: number; rank: number; me: boolean }[];
  /** Set when this race closed the cup. */
  end: CupEnd | null;
  /** The cup still running: the line the player is chasing (career.ts cupGoal). */
  goal?: string;
  /** The division the next race is in, and the season (C.TIERS name). */
  next: string;
  season: string;
}

export interface RaceResult {
  place: number;
  total: number;
  prize: number;
  kos: number;
  koBonus: number;
  grudgeKos: number;
  grudgeBonus: number;
  shoves: number;
  shoveBonus: number;
  /** Near misses and KO chains, and what each paid. */
  flair: Flair;
  fines: number;
  earned: number;
  /** What the showing off paid into the show purse, which only the wardrobe spends (3.3.79). */
  show: number;
  time: number;
  grudges: string[];
  league: League;
  /** The feuds after this race: what the nemesis paid, and who the nemesis is now. */
  feud: { out: FeudOutcome; nemesis: Nemesis | null; name: (id: number) => string };
  /** The day's challenges after this race, and what they paid. */
  daily: DailyOutcome;
  /** Achievements this race (or a purchase after it) won, each paid once. */
  ach: Unlocked[];
  /** What this race opened: garage tabs, the shift, new rides (S09: told in beats, not in the bill). */
  news: News[];
  /** The weekly mutator this race ran under (its prize was raised). */
  mutator: Mutator | null;
  /** Cash a rewarded ad would add (doubling this race's earnings); 0: not on offer. */
  double: number;
  /** The ad was watched and the cash added. */
  doubled: boolean;
}

export interface ResultActions {
  /** The garage: upgrades, rides and looks, on their own screen. */
  garage: () => void;
  double: () => void;
  again: () => void;
  /** A security shift instead of the next race (offered once they are open). */
  shift: () => void;
  /** Back to the title card, where the launch game, the board and the achievements live. */
  home: () => void;
}

/** How long the screen is up before a tap or key on it counts. */
const ARM_MS = 600;

export class Results {
  private shownAt = 0;
  private again: (() => void) | null = null;

  /** S05: a pill at the bottom of the screen while the card runs on below it. */
  private readonly hint: HTMLElement;
  /** S09: the achievements and unlocks, one beat each, over the card. */
  private readonly beats: Beats;
  /** The race whose total last counted up, and to what: a redraw does not count it again. */
  private rolled: { res: RaceResult; to: number } | null = null;
  private roll = 0;

  constructor(private readonly el: HTMLElement) {
    this.hint = el.appendChild(document.createElement('div'));
    this.hint.className = 'scrollhint';
    this.beats = new Beats(el);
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
    this.hint.innerHTML = `${icon('up')} ${t('moreBelow')}`;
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
    this.beats.clear();
    cancelAnimationFrame(this.roll);
  }

  /** Enter or Space: the main button, once the screen can be read. True if it went on. */
  continue(): boolean {
    if (!this.open || !this.armed || !this.again) return false;
    this.again();
    return true;
  }

  /** A finished security shift. */
  showShift(r: ShiftResult, save: Save, on: ShiftActions): void {
    this.shownAt = performance.now();
    const card = this.el.querySelector('.card') as HTMLElement;
    card.innerHTML = shiftHtml(r, save);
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
    card.innerHTML = freeHtml(r, save, can);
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
    card.innerHTML = dailyRaceHtml(r, save);
    const guard = (f: () => void) => () => {
      if (this.armed) f();
    };
    this.again = on.again;
    (card.querySelector('.again') as HTMLButtonElement).onclick = guard(on.again);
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
    card.innerHTML = `
      <h2 class="${res.place === 1 ? 'win' : ''}">${t('place', { o: ord(res.place) })}</h2>
      <div class="sub">${res.time.toFixed(1)} s</div>
      ${billHtml(res)}
      ${n >= NEW.double && res.double > 0 && !res.doubled ? `<button class="double"><span>${icon('play')} ${t('double', { n: res.double })}</span><small>${t('watchAd')}</small></button>` : ''}
      ${more(res, d, n)}
      <div class="cashline">${t('cash')} <b>${money(save.cash)}</b>${save.show ? ` <em>${t('showCash')} <b>${money(save.show)}</b></em>` : ''}</div>
      <div class="acts"><button class="primary again">${againLabel(res.league)}</button>
      <div class="tiles">${garageButton(save)}${shiftOpen(save) ? shiftButton(save, 'shift shiftgo') : ''}${n >= NEW.home ? `<button class="shift home">${t('toMenu')}</button>` : ''}</div></div>`;
    const guard = (f: () => void) => () => {
      if (this.armed) f();
    };
    (card.querySelector('.garagego') as HTMLButtonElement).onclick = guard(on.garage);
    this.again = on.again;
    (card.querySelector('.again') as HTMLButtonElement).onclick = guard(on.again);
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
    const wait = this.count(res, card);
    this.beats.tell(res, wait);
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
    const b = card.querySelector<HTMLElement>('.rows .earned b');
    if (!b || from === to) return 0;
    if (MOTION.calm) {
      sfx.coin();
      return 0;
    }
    const t0 = performance.now();
    const step = () => {
      const ms = performance.now() - t0;
      b.textContent = money(rollAt(from, to, ms));
      if (ms < ROLL_MS) this.roll = requestAnimationFrame(step);
      else sfx.coin();
    };
    step();
    return ROLL_MS;
  }
}
