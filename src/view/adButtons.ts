// S16 (§3.3.113): the buttons for src/adSlots.ts -- a free tune-up level and a test ride in the garage,
// a step on a weekly task on the week page, a swapped challenge on the daily page. Each is drawn only
// while its slot is open (ads there, today's cap not spent); otherwise the line is simply not there.
// A tap disables the button, and whatever the ad does, the page redraws: nothing waits on it.

import { icon } from './icons';
import { t } from '../i18n';
import { tl, loadLate } from '../i18n/late';
import { cue } from '../cues';
import { slotOpen, offer, watch, swapDaily, stepTask, freeTune, lendRide, trialRide, type Slot } from '../adSlots';
import { rideState, type UpKey } from '../garageRules';
import { VEHICLES } from '../sim/ladder';
import { TUNE_MAX } from '../tune';
import { weekRows } from '../weekly';
import { weekStep } from '../weekPay';
import { colOf } from '../col';
import { rows } from '../daily';
import { mendNow, mendable } from '../streakMend';
import { UP_NAMES, tuneOpen } from './garage';
import { rideName } from '../rideText';
import type { Save } from '../meta';
import '../style.store.css';

const play = icon('play');

/** The garage's tune-up tab: one free level on a stat that can take one. */
export function adTuneHtml(save: Save): string {
  if (!tuneOpen(save) || !slotOpen(save, 'free_tune')) return '';
  const ks = (Object.keys(UP_NAMES) as UpKey[]).filter((k) => save.tune[k] < TUNE_MAX);
  if (!ks.length) return '';
  offer('free_tune');
  const bs = ks.map((k) => `<button class="x2" data-ft="${k}">${play} ${t(UP_NAMES[k])}</button>`).join('');
  return `<div class="adline"><span>${tl('adTune')}</span>${bs}</div>`;
}

/** The rides tab: the ride lent for the next race, or the rides on sale that can be tried for one. */
export function adRideHtml(save: Save): string {
  const lent = trialRide(save);
  if (lent !== null) return `<div class="adline on"><span>${tl('adTrying', { r: rideName(lent) })}</span></div>`;
  if (!slotOpen(save, 'test_ride')) return '';
  const vs = VEHICLES.map((_, i) => i).filter((i) => rideState(save, i) === 'buy');
  if (!vs.length) return '';
  offer('test_ride');
  const bs = vs.map((i) => `<button class="x2" data-tr="${i}">${play} ${rideName(i)}</button>`).join('');
  return `<div class="adline"><span>${tl('adTry')}</span>${bs}</div>`;
}

/** One weekly task's step button, for a task not done yet. */
export function adStepHtml(save: Save, i: number): string {
  const r = weekRows(colOf(save).wk)[i];
  if (!r || r.done || !slotOpen(save, 'week_step')) return '';
  offer('week_step');
  return `<button class="x2 adstep" data-ws="${i}">${play} ${tl('adStep', { n: weekStep(r.kind) })}</button>`;
}

/** T07: the streak calendar's mend for an ad, while the day's run can be mended (src/streakMend.ts). */
export function adMendHtml(save: Save): string {
  if (!mendable(save.streak) || !slotOpen(save, 'streak_mend')) return '';
  offer('streak_mend');
  return `<button class="x2" data-sm="1">${play} ${tl('mendAd')}</button>`;
}

/** Put a swap button on each of today's challenges not done yet, on the open daily page. */
export async function addSwaps(page: HTMLElement, save: Save, redraw: () => void): Promise<void> {
  await loadLate();
  if (!slotOpen(save, 'daily_swap') || !page.isConnected) return;
  const dcs = page.querySelectorAll<HTMLElement>('.daily .dc');
  rows(save.daily).forEach((r, i) => {
    const dc = dcs[i];
    if (r.done || !dc) return;
    dc.classList.add('swap');
    dc.insertAdjacentHTML('beforeend', `<button class="x2" data-ds="${i}">${play} ${tl('adSwap')}</button>`);
  });
  if (page.querySelector('[data-ds]')) offer('daily_swap');
  bindAds(page, save, redraw);
}

/** Wire every ad button under `el`. */
export function bindAds(el: HTMLElement, save: Save, redraw: () => void): void {
  const on = (attr: string, slot: Slot, grant: (v: string) => boolean) =>
    el.querySelectorAll<HTMLButtonElement>(`[data-${attr}]`).forEach((b) => {
      b.onclick = () => {
        el.querySelectorAll<HTMLButtonElement>(`[data-${attr}]`).forEach((x) => (x.disabled = true));
        void watch(save, slot, () => grant(b.dataset[attr] ?? '')).then((ok) => {
          if (ok) cue('coin');
          redraw();
        });
      };
    });
  on('ft', 'free_tune', (k) => freeTune(save, k as UpKey));
  on('tr', 'test_ride', (v) => lendRide(save, Number(v)));
  on('ws', 'week_step', (i) => stepTask(save, Number(i)) !== null);
  on('ds', 'daily_swap', (i) => swapDaily(save, Number(i)));
  on('sm', 'streak_mend', () => mendNow(save, 'ad'));
}
