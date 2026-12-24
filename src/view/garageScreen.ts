// The garage screen itself: its three tabs and the class that draws them. Loaded the first time the garage
// opens (S03), so a first race does not carry it; what the title card and the results need to know about
// the garage -- the badge, the stop, the gear gap -- stays in ./garage.

import { rivals } from './rivalsLoad';
import { icon } from './icons';
import { t, money, type Key } from '../i18n';
import { UPGRADE_MAX, UPGRADE_CAP, VEHICLES, DIVISIONS, TIERS, type Vehicle } from '../sim/ladder';
import { rideState, upgradeLock, upgradePrice, type UpKey } from '../garageRules';
import { PAINTS } from '../shop';
import { tunePrice, repairPrice, WEAR_AT, TUNE_MAX } from '../tune';
import { shopHtml, bindShop } from './shop';
import { rideThumb } from './thumbs';
import { stageName } from '../names';
import { UP_NAMES, rideName, stopPick, stopStack, tuneOpen, type GarageActions, type Tab } from './garage';
import { isOpen } from '../opens';
import type { Save } from '../meta';
import { pitHtml, bindPit } from './pitTab';
import { tl, lateReady, loadLate, type LateKey } from '../i18n/late';
import { openRebirth } from './rebirthScreen';
import { adTuneHtml, adRideHtml, bindAds } from './adButtons';
import { tabHint } from './tabHint';
import { metalOf } from '../rebirthGifts';
import '../style.gscreen.css';

/** What each level does, in the player's words. Only the race-1 stop shows these (3.3.72). */
const UP_WHAT: Record<UpKey, LateKey> = {
  top: 'upTopWhat',
  steer: 'upSteerWhat',
  hp: 'upHpWhat',
};
const locked = (what: string) => `${icon('lock')} ${tl('unlocks', { s: what })}`;

/** The ride's knack (§3.3.110, src/sim/ladder.ts PERK), once the lazy text naming it is here. */
function knack(v: Vehicle): string {
  const k = rivals()?.talk.gearText()?.perk[v.perk];
  return k ? `<small class="knack">${k[0]}: ${k[1]}</small>` : '';
}

/** What a vehicle adds over the scooter, in the player's words. */
function statLine(v: Vehicle): string {
  const sg = (n: number) => (n > 0 ? '+' : n < 0 ? '−' : '±') + Math.abs(n);
  if (!v.top && !v.steer && !v.hp && !v.accel) return tl('baseline');
  return [
    v.top ? `${sg(Math.round(v.top * 3.6))} ${t('kmh')}` : '',
    v.accel ? `${sg(v.accel)} ${tl('kick')}` : '',
    v.steer ? `${sg(v.steer)} ${t('grip')}` : '',
    v.hp ? `${sg(v.hp)} ${tl('tough')}` : '',
  ]
    .filter(Boolean)
    .join(' · ');
}

/**
 * The three stats: pips, what the next level costs, and beside it what one race of it costs (3.3.70).
 * The tune-up sits here rather than on a tab of its own because this is where the player meets the wall
 * -- the row that says "unlocks: Pro" is the row that can also say "$600, just for this race".
 */
function upsHtml(save: Save, pick: UpKey | null): string {
  return (Object.keys(UP_NAMES) as UpKey[])
    .map((k) => {
      const lvl = save.up[k];
      const cost = upgradePrice(save, k);
      const lock = upgradeLock(save, k);
      const cap = UPGRADE_CAP[save.tier][k];
      // U06: the level is a row of cells -- the bought ones hazard-striped, the next one marked, and
      // blinking while it is affordable (style.gscreen.css), the ones past this season's cap dashed
      const can = cost !== null && save.cash >= cost;
      const pips =
        Array.from(
          { length: UPGRADE_MAX[k] },
          (_, i) => `<i class="${i < lvl ? 'on' : i >= cap ? 'lock' : i === lvl && cost !== null ? 'nx' : ''}"></i>`,
        ).join('') + '<i class="fit"></i>'.repeat(save.tune[k]);
      const label = cost !== null ? money(cost) : lock ? locked(lock) : t('max');
      // 3.3.78: the tune-up stacks to TUNE_MAX, so the button sells the next level rather than the only
      // one, and says which it is -- `+2` after one is on. It only reads "fitted" once there is no more.
      const fit = save.tune[k];
      const full = fit >= TUNE_MAX;
      const tp = tunePrice(save, k);
      const tune = !tuneOpen(save)
        ? ''
        : `<button class="tune${fit ? ' on' : ''}" data-t="${k}"${full || save.cash < tp ? ' disabled' : ''}>${full ? tl('tuneOn') : `+${fit + 1} · ${money(tp)}`}</button>`;
      const first = pick !== null && k === pick;
      const rec = first ? ` <em class="rec">${tl('recUp')}</em>` : '';
      return `<div class="up${first ? ' rec' : ''}${can ? ' can' : ''}"><div class="upname">${t(UP_NAMES[k])}${rec}<div class="pips">${pips}</div>${pick ? `<small class="what">${tl(UP_WHAT[k])}</small>` : ''}</div>
      ${tune}<button data-k="${k}"${cost === null && lock ? ' class="lk"' : ''} ${can ? '' : 'disabled'}>${label}</button></div>`;
    })
    .join('');
}

/** How dented the ride is and what beating it out costs; it only starts marking in the second season. */
function condHtml(save: Save): string {
  if (save.tier < WEAR_AT && save.wear === 0) return '';
  const price = repairPrice(save);
  const mint = save.wear <= 0;
  return `<div class="up cond"><div class="upname">${t('cond')}<div class="bar"><i style="width:${Math.round((1 - save.wear) * 100)}%"></i></div></div>
    <button class="fix" data-r="1"${mint || save.cash < price ? ' disabled' : ''}>${mint ? tl('mint') : `${tl('repair')} · ${money(price)}`}</button></div>`;
}

/** The rides: the one being ridden, the others owned, the next to buy, and what is still locked. */
function ridesHtml(save: Save): string {
  const cards = VEHICLES.map((v, i) => {
    const st = rideState(save, i);
    const label =
      st === 'riding'
        ? t('riding')
        : st === 'owned'
          ? tl('rideIt')
          : st === 'buy'
            ? money(v.price)
            : locked(stageName(v.rung % DIVISIONS.length, Math.floor(v.rung / DIVISIONS.length), 0, save.reborn));
    const off = st === 'riding' || st === 'locked' || (st === 'buy' && save.cash < v.price);
    // the ride in the player's own paint, so the card shows the thing they would be riding (3.3.66)
    return `<button class="ride ${st}" data-v="${i}" ${off ? 'disabled' : ''}>${rideThumb(i, PAINTS[save.paint.cur].ride)}
      <b>${rideName(i)}</b><span>${statLine(v)}</span><small>${t(`blurb${i}` as Key)}</small>${knack(v)}<i>${label}</i></button>`;
  }).join('');
  return `<div class="rides">${cards}</div>`;
}

/** The garage overlay: one tab at a time, and a way back out. */
export class Garage {
  private tab: Tab = 'up';
  private save: Save | null = null;
  private on: GarageActions | null = null;

  constructor(private readonly el: HTMLElement) {
    el.addEventListener('click', (e) => {
      const b = (e.target as Element).closest<HTMLButtonElement>('button[data-tab]');
      if (!b) return;
      this.tab = b.dataset.tab as Tab;
      this.draw();
    });
  }

  get open(): boolean {
    return !this.el.classList.contains('hidden');
  }

  private shownAt = 0;

  /** Enter or Space on the stop before a race: the race, once the screen has been up long enough to read
   *  (the same 600 ms as the results, or the key that went on from the results would skip it). */
  continue(): boolean {
    if (!this.open || !this.on?.next) return false;
    if (performance.now() - this.shownAt < 600) return true;
    if (this.mustBuy) this.firstBuy();
    else this.on.close();
    return true;
  }

  /** 3.3.64: the stop holds the race back until the upgrade it came up for is bought. On r45 the stop was
   *  up for 1 s for 10 of 11 players and 1 bought: they tapped its button where the results' had been.
   *  `stopPick` is null the moment there is nothing affordable left to sell, so there is always a way on. */
  get mustBuy(): boolean {
    return !!this.on?.next && !!this.save && stopPick(this.save) !== null;
  }

  /** The stop's one tap (3.3.72): fit what it recommends -- at a division step the whole stack of top
   *  speed that step asks for (3.3.83) -- and on to the race. */
  private firstBuy(): void {
    const save = this.save;
    const on = this.on;
    if (!save || !on) return;
    const k = stopPick(save);
    if (!k) return;
    // the stack still goes through one level at a time, so each lands in the funnel as its own
    // `upgrade_purchased` (the r53 read could not tell speed from toughness: only `up_total` was on the
    // wire), but it pays, saves and redraws once (src/shopping.ts)
    if (k === 'top') on.buyLevels('top', stopStack(save).n);
    else on.buy(k);
    on.close();
  }

  show(save: Save, on: GarageActions): void {
    this.shownAt = performance.now();
    this.save = save;
    this.on = on;
    if (!this.tabs(save).includes(this.tab) || this.mustBuy) this.tab = 'up';
    this.el.classList.remove('hidden');
    this.draw();
    // the pit's and the rebuild's words are a chunk of their own (S13): English until they are in
    if (!lateReady()) void loadLate().then(() => this.redraw());
  }

  hide(): void {
    this.el.classList.add('hidden');
    this.save = null;
    this.on = null;
  }

  /** After a purchase, and when the language changes. */
  redraw(): void {
    if (this.open && this.save) this.draw();
  }

  private tabs(save: Save): Tab[] {
    const ts: Tab[] = ['up'];
    if (isOpen(save, 'rides')) ts.push('rides');
    if (isOpen(save, 'looks')) ts.push('looks');
    if (isOpen(save, 'pit')) ts.push('pit');
    return ts;
  }

  private draw(): void {
    const save = this.save;
    const on = this.on;
    if (!save || !on) return;
    const card = this.el.querySelector('.card') as HTMLElement;
    const names: Record<Tab, string> = {
      up: tl('upgrades'),
      rides: t('rides'),
      looks: t('looks'),
      pit: tl('pitTab'),
    };
    // one tab is not a choice: on the race-1 stop the lone "Upgrades" tab was a 60 px black slab above
    // the three rows it labelled, on the one screen that should read as a single step (3.3.72)
    const open = this.tabs(save);
    const tabs =
      open.length < 2
        ? ''
        : open
            .map((x) => `<button class="tab ${x === this.tab ? 'on' : ''}" data-tab="${x}">${names[x]}</button>`)
            .join('');
    const pick = this.mustBuy ? stopPick(save) : null;
    const body =
      this.tab === 'up'
        ? `<div class="ups">${upsHtml(save, pick)}${condHtml(save)}${tuneOpen(save) ? `<small class="tip">${tl('tuneTip')}</small>` : ''}${pick ? '' : adTuneHtml(save)}</div>`
        : this.tab === 'rides'
          ? ridesHtml(save) + adRideHtml(save)
          : this.tab === 'pit'
            ? pitHtml(save)
            : shopHtml(save);
    // on the stop before a race, the line says why the garage came up, and the upgrades in reach move.
    // 3.3.83: at a division step it names the division, because that is the whole of the player's news --
    // the field just got 7 m/s faster and nothing on the results card said so.
    const hint =
      !on.next || !pick
        ? ''
        : `<div class="ghint">${pick === 'top' ? tl('gearUp', { d: stageName(save.div, save.tier, 0, save.reborn) }) : t('firstUp')}</div>`;
    // 3.3.66: leaving is not what this screen is for, so Back is a small white button at the top, where
    // every second-level page keeps it. The big yellow button at the foot is left for the one case where
    // going on IS the point: the stop that stands between the results and the next race.
    // U06: a round blue sign at the head's left, the word kept for the screen reader
    const back = on.next ? '' : `<button class="back gback" aria-label="${t('back')}">${icon('left')}</button>`;
    // 3.3.72: while the stop is waiting, the foot button is the purchase itself -- one tap fits what it
    // recommends and goes racing. A disabled button at the foot of a screen with no way back is what
    // 3.3.64 watched ten of eleven players tap once and leave, so there is never one: with nothing left
    // to sell `pick` is null and the button is the race.
    const stack = pick === 'top' ? stopStack(save) : null;
    const sell = !pick
      ? null
      : stack
        ? { s: `${t('upTop')} ×${stack.n}`, n: money(stack.cost) }
        : { s: t(UP_NAMES[pick]), n: money(upgradePrice(save, pick) ?? 0) };
    const go = !on.next
      ? ''
      : sell
        ? `<button class="primary gfirst">${tl('firstBuy', sell)}</button>`
        : `<button class="primary gback">${tl('nextRace')} ${icon('play')}</button>`;
    // both purses once the looks are open, because from there on half of what is on sale is priced in the
    // other one and a player looking at a $400 paint needs to see which $400 the game means (3.3.79)
    // U06: two white plates on the head's right, the banknote and the show purse's pink star (the mark its
    // prices carry in the pit) instead of the words, which stay on as the plates' names
    const purses = `<div class="gpurse"><b title="${t('cash')}">${money(save.cash)}</b>${isOpen(save, 'looks') ? `<b class="sh" title="${tl('showCash')}">${money(save.show)}</b>` : ''}</div>`;
    // S13: the rebuild is offered from the last season on, and its badge stays up for good after the first
    const legend = save.tier === TIERS.length - 1 || save.reborn > 0;
    // T07: in the rebuilds' metal from the fifth on (src/rebirthGifts.ts)
    const badge =
      save.reborn > 0
        ? `<span class="rbadge m-${metalOf(save.reborn)}">${tl('rbBadge', { n: save.reborn })}</span>`
        : '';
    // U06: the rebuild is a plate at the end of the tab row, no longer a second round sign in the head
    const rb = legend && !on.next ? `<button class="rbopen">${tl('rbOpen')}</button>` : '';
    card.innerHTML = `<div class="ghead">${back}<h2>${t('garage')}${badge}</h2>${purses}</div>
      ${hint}${tabs || rb ? `<div class="tabs">${tabs}${rb}</div>` : ''}
      <div class="gbody${hint ? ' first' : ''}">${body}</div>
      ${go}`;
    const row = card.querySelector<HTMLElement>('.tabs');
    if (row) {
      tabHint(row); // makes the row a scroll box (.over) when it is wider than the card
      // U06: it may be, now that the rebuild sits at its end; keep the picked tab in view
      const pick = row.querySelector('.tab.on')?.getBoundingClientRect();
      const edge = row.getBoundingClientRect().right - 40;
      if (pick && pick.right > edge) row.scrollLeft += pick.right - edge;
    }
    const pass = (f: () => void) => () => f();
    card.querySelectorAll<HTMLButtonElement>('.ups:not(.pits) .up button').forEach((b) => {
      b.onclick = b.dataset.t
        ? () => on.tune(b.dataset.t as UpKey)
        : b.dataset.r
          ? () => on.repair()
          : () => on.buy(b.dataset.k as UpKey);
    });
    card.querySelectorAll<HTMLButtonElement>('.ride').forEach((b) => {
      b.onclick = () => on.ride(Number(b.dataset.v));
    });
    bindShop(card, pass, on);
    bindPit(card, save, on);
    bindAds(card, save, () => this.redraw());
    const ro = card.querySelector<HTMLButtonElement>('.rbopen');
    if (ro)
      // in this chunk, not one of its own: a lazy chunk under this lazy chunk split i18n and names out of
      // the first screen (0.6 kB, 3.3.109). It adds 1.5 kB here.
      ro.onclick = () =>
        openRebirth(
          save,
          () => this.redraw(),
          () => on.rebuilt?.(),
        );
    const gb = card.querySelector<HTMLButtonElement>('.gback');
    if (gb)
      gb.onclick = () => {
        if (!this.mustBuy) on.close();
      };
    const gf = card.querySelector<HTMLButtonElement>('.gfirst');
    if (gf) gf.onclick = () => this.firstBuy();
  }
}
