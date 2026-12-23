// T11 (§3.3.134): the card after an event run. The run's score line by line (the daily's scoring,
// src/dailyRace.ts), then what the week's event did with it: the board of your best five, the first-run
// purse, the score goals reached and the progress-track points. In the results screen's chunk. U03
// (§3.3.151): the score is a white plate with a flag and its unit; its lines fold under it.

import type { Save } from '../meta';
import type { DailyScore } from '../dailyDay';
import type { EvOutcome } from '../events';
import { t, ord, num, money, type Key } from '../i18n';
import { tl, type LateKey } from '../i18n/late';
import { row } from './resultBits';
import { icon } from './icons';
import '../style.live.css';
import type { DayOut } from '../tomorrow';
import type { LabEnd } from '../lab/core/run';

export interface EventResult {
  score: DailyScore;
  out: EvOutcome;
  /** The event's rule set (src/events.ts RECIPES) and its mutator. */
  id: string;
  mut: string;
  /** The event is still on: another run counts. */
  on: boolean;
  /** S19: the day's races and tomorrow's gift (src/tomorrow.ts). */
  day?: DayOut;
  /** G01: what the crash lab made of the race, once it has settled it (src/lab/core/run.ts). */
  lab?: Promise<LabEnd | null>;
}

export interface EventActions {
  again: () => void;
  home: () => void;
}

/** The week's board: your best five, this run's place marked. */
export function boardHtml(top: number[], rank: number): string {
  if (!top.length) return '';
  const rows = top
    .map((n, i) => `<div class="tl${i + 1 === rank ? ' me' : ''}"><span>${ord(i + 1)}</span><b>${num(n)}</b></div>`)
    .join('');
  return `<div class="evboard"><div class="cuphead">${tl('evBoard')}</div>${rows}</div>`;
}

export function eventHtml(r: EventResult, save: Save): string {
  const s = r.score;
  const o = r.out;
  const pts = (n: number) => (n < 0 ? '−' : '') + num(Math.abs(n));
  const goals = o.goals.map((g) => row(tl('evGoalHit', { n: g + 1 }), '', 'good')).join('');
  return `
    <div class="score${o.best ? ' win' : ''}">${icon('flag')}<b>${num(s.total)}</b><small>${tl('dRaceScore')}</small></div>
    <div class="sub">${o.best ? tl('dRaceBeat') : tl('dRaceBest', { n: num(o.was) })} · ${tl(`ev_${r.id}` as LateKey)} · ${t(`mut_${r.mut}` as Key)}</div>
    <details class="more"><summary><span>${tl('details')}</span></summary><div class="rows">
      ${row(t('place', { o: ord(s.place) }), pts(s.placePts))}
      ${s.kos ? row(t('kos', { n: s.kos }), pts(s.koPts), 'good') : ''}
      ${s.shoves ? row(t('shoves', { n: s.shoves }), pts(s.shovePts), 'good') : ''}
      ${s.near ? row(tl('nearMisses', { n: s.near }), pts(s.nearPts), 'good') : ''}
      ${s.chain ? row(tl('koChains', { n: s.chain + 1 }), pts(s.chainPts), 'good') : ''}
      ${s.falls ? row(tl('dRaceFalls', { n: s.falls }), pts(s.fallPts), 'bad') : ''}
      ${row(tl('dRaceTime', { n: s.time.toFixed(1) }), pts(s.timePts), 'bad')}
      ${row(tl('dRaceScore'), num(s.total), 'total')}
    </div></details>
    <div class="rows">${o.first && o.cash ? row(tl('evFirst'), '', 'good') : ''}${goals}${o.cash ? row(t('cash'), `+${money(o.cash)}`, 'good') : ''}${o.show ? row(tl('showCash'), `+${money(o.show)}`, 'good') : ''}${o.pts ? row(tl('trkPtsWon'), `+${num(o.pts)}`, 'good') : ''}</div>
    ${boardHtml(o.top, o.rank)}
    <div class="cashline">${t('cash')} <b>${money(save.cash)}</b>${save.show ? ` <em>${tl('showCash')} <b>${money(save.show)}</b></em>` : ''}</div>
    <div class="acts">${r.on ? `<button class="primary again">${tl('dRaceAgain')}</button>` : ''}
    <button class="shift home${r.on ? '' : ' primary'}">${tl('toMenu')}</button></div>`;
}
