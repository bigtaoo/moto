// The side races' results cards: a security shift, a free race and the daily challenge. Each is one
// short card; the Results class (results.ts) puts it up and wires its buttons. Split out in S09.

import { icon } from './icons';
import type { Save } from '../meta';
import { t, ord, money, num } from '../i18n';
import { tl } from '../i18n/late';
import type { ShiftResult } from '../shift';
import type { FreeResult } from '../free';
import type { DailyRaceResult } from '../dailyRace';
import { row, shiftButton } from './resultBits';

/** A finished shift's buttons: back to the cup, or another shift. */
export interface ShiftActions {
  again: () => void;
  shift: () => void;
  home: () => void;
}

export interface FreeActions {
  /** Ride the same track for the same stake again (off when the cash is no longer there). */
  again: () => void;
  /** Pick another track. */
  pick: () => void;
  home: () => void;
}

/** A finished daily challenge's buttons. */
export interface DailyRaceActions {
  /** Ride today's race again, for a better score. */
  again: () => void;
  home: () => void;
}

/** A finished security shift: who was caught and what it paid. */
export function shiftHtml(r: ShiftResult, save: Save): string {
  return `
    <h2 class="${r.caught >= r.of ? 'win' : ''}">${tl('shiftOver')}</h2>
    <div class="sub">${tl('unitS', { n: r.time.toFixed(1) })}</div>
    <div class="rows">
      ${row(tl('shiftCaught', { n: r.caught, m: r.of }), money(r.bounty))}
      ${r.sweep ? row(tl('shiftSweep'), money(r.sweep), 'good') : ''}
      ${row(t('earned'), money(r.earned), 'total')}
    </div>
    <div class="cashline">${t('cash')} <b>${money(save.cash)}</b></div>
    <div class="acts"><button class="primary again">${tl('backToCup')}</button>
    ${shiftButton(save, 'shift shiftgo')}
    <button class="shift home">${tl('toMenu')}</button></div>`;
}

/** A finished free race: the stake, what the place brought back, and nothing else (3.3.69). */
export function freeHtml(r: FreeResult, save: Save, again: boolean): string {
  const net = r.paid - r.stake;
  // Nothing staked, nothing to settle: a ride for its own sake shows the place and the time, and the win
  // is a win. With a stake the three rows are the whole story, and only a profit is called one.
  const rows =
    r.stake === 0
      ? ''
      : `
    <div class="rows">
      ${row(t('freeStake'), money(-r.stake), 'bad')}
      ${row(t('prize', { o: ord(r.place) }), money(r.paid), r.paid ? 'good' : '')}
      ${row(t('earned'), money(net), 'total')}
    </div>`;
  return `
    <h2 class="${r.stake === 0 ? (r.place === 1 ? 'win' : '') : net > 0 ? 'win' : ''}">${t('place', { o: ord(r.place) })}</h2>
    <div class="sub">${r.name} · ${tl('unitS', { n: r.time.toFixed(1) })}</div>
    ${rows}
    <div class="cashline">${t('cash')} <b>${money(save.cash)}</b></div>
    <div class="acts"><button class="primary again"${again ? '' : ' disabled'}>${r.stake === 0 ? tl('freeAgainFree') : tl('freeAgain', { n: money(r.stake) })}</button>
    <div class="tiles"><button class="shift freego">${icon('flag')} ${t('freeRace')}</button>
      <button class="shift home">${tl('toMenu')}</button></div></div>`;
}

/**
 * A finished daily challenge: where every point came from, and whether it beat today's best. The card is
 * the whole scoring rule written out -- there is nowhere else to read it, and a player who cannot see
 * where the points went cannot ride the day any better tomorrow (3.3.76).
 */
export function dailyRaceHtml(r: DailyRaceResult, save: Save): string {
  const s = r.score;
  const pts = (n: number) => (n < 0 ? '−' : '') + num(Math.abs(n));
  return `
    <h2 class="${r.best ? 'win' : ''}">${num(s.total)}</h2>
    <div class="sub">${r.best ? tl('dRaceBeat') : tl('dRaceBest', { n: num(r.was) })} · ${r.name}${r.mutator ? ` · ${t(`mut_${r.mutator}`)}` : ''}</div>
    <div class="rows">
      ${row(t('place', { o: ord(s.place) }), pts(s.placePts))}
      ${s.kos ? row(t('kos', { n: s.kos }), pts(s.koPts), 'good') : ''}
      ${s.shoves ? row(t('shoves', { n: s.shoves }), pts(s.shovePts), 'good') : ''}
      ${s.near ? row(tl('nearMisses', { n: s.near }), pts(s.nearPts), 'good') : ''}
      ${s.chain ? row(tl('koChains', { n: s.chain + 1 }), pts(s.chainPts), 'good') : ''}
      ${s.falls ? row(tl('dRaceFalls', { n: s.falls }), pts(s.fallPts), 'bad') : ''}
      ${row(tl('dRaceTime', { n: s.time.toFixed(1) }), pts(s.timePts), 'bad')}
      ${row(tl('dRaceScore'), num(s.total), 'total')}
    </div>
    <div class="rows">${r.paid ? row(tl('dRacePay'), money(r.paid), 'good') : ''}${row(t('boardDaily'), num(r.pts), 'total')}</div>
    <div class="cashline">${t('cash')} <b>${money(save.cash)}</b></div>
    <div class="acts"><button class="primary again">${tl('dRaceAgain')}</button>
    <button class="shift home">${tl('toMenu')}</button></div>`;
}
