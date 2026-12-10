// The garage's pit tab (S13): the services for the next cup race, the sponsor's deals and the show purse's
// rentals, every one bought again whenever it is used up. The rules are src/pit.ts; this is the HTML and
// its buttons. Comes with the garage's chunk.

import '../style.pit.css';
import type { Save } from '../meta';
import {
  PIT,
  SIM_READY,
  can,
  buy,
  fromShow,
  kosNeed,
  pitOf,
  plateOn,
  price,
  sign,
  stakeOf,
  type DealKind,
  type Service,
} from '../pit';
import { tl, type LateKey } from '../i18n/late';
import { money } from '../i18n';
import { today } from '../daily';
import type { GarageActions } from './garage';

const DEALS: DealKind[] = ['podium', 'kos', 'clean'];
const DEAL_KEY: Record<DealKind, LateKey> = { podium: 'dealPodium', kos: 'dealKos', clean: 'dealClean' };
const dealName = (k: DealKind, n: number) => tl(DEAL_KEY[k], { n });

/** One service: its name and what it does, and the button that buys it (or says it is booked). */
function row(save: Save, k: Service, name: LateKey, tip?: LateKey): string {
  const p = pitOf(save);
  const on = k === 'plate' ? plateOn(save) : p[k] === true;
  const label =
    on && k !== 'plate' ? tl('booked') : `${money(price(save, k))}${fromShow(k) ? '<em class="sh"></em>' : ''}`;
  const left = k === 'plate' && on ? ` <em class="rec">${tl('plateLeft', { n: (p.plate ?? 0) - today() })}</em>` : '';
  return `<div class="up pit${on ? ' on' : ''}"><div class="upname">${tl(name)}${left}${tip ? `<small class="what">${tl(tip)}</small>` : ''}</div>
    <button data-pit="${k}"${can(save, k) ? '' : ' disabled'}>${label}</button></div>`;
}

export function pitHtml(save: Save): string {
  const p = pitOf(save);
  const stake = stakeOf(save);
  const d = p.deal;
  const deals = d
    ? `<div class="up pit on"><div class="upname">${tl('dealOn', { what: dealName(d.kind, d.need), n: d.of - d.left, m: d.of })}
        <small class="what">${tl('dealTerms', { s: d.stake, p: d.pay })}</small></div></div>`
    : DEALS.map(
        (k) => `<div class="up pit"><div class="upname">${dealName(k, kosNeed(save))}
        <small class="what">${tl('dealTerms', { s: stake, p: Math.round((stake * PIT.deals[k]) / 10) * 10 })}</small></div>
        <button data-deal="${k}"${save.cash < stake ? ' disabled' : ''}>${tl('dealSign')}</button></div>`,
      ).join('');
  const race = [
    row(save, 'insure', 'insure', 'insureTip'),
    SIM_READY ? row(save, 'bribe', 'bribe', 'bribeTip') : '',
    SIM_READY ? row(save, 'mate', 'mate', 'mateTip') : '',
  ].join('');
  return `<div class="ups pits">
    <div class="cuphead">${tl('pitHead')}</div>${race}<small class="tip">${tl('pitTip')}</small>
    <div class="cuphead">${tl('dealHead')}</div>${deals}<small class="tip">${tl('dealTip', { n: PIT.races })}</small>
    <div class="cuphead">${tl('showHead')}</div>${row(save, 'fx', 'fx')}${row(save, 'intro', 'intro')}${row(save, 'plate', 'plate')}
    <small class="tip">${tl('showTip')}</small></div>`;
}

/** Wire the tab's buttons; every purchase goes through the garage's `spend` (the coin, the save, the redraw). */
export function bindPit(card: HTMLElement, save: Save, on: GarageActions): void {
  card.querySelectorAll<HTMLButtonElement>('button[data-pit]').forEach((b) => {
    const k = b.dataset.pit as Service;
    b.onclick = () =>
      on.spend(
        'pit_bought',
        () => buy(save, k),
        () => ({ kind: k }),
      );
  });
  card.querySelectorAll<HTMLButtonElement>('button[data-deal]').forEach((b) => {
    const k = b.dataset.deal as DealKind;
    b.onclick = () =>
      on.spend(
        'deal_signed',
        () => sign(save, k),
        () => ({ kind: k }),
      );
  });
}
