// The rebuild's own screen and its ceremony (S13, 返厂重造): what a career gives up and what it gets, a second
// tap to be sure, and then the badge, the new pay and the paint land one after another. The rules are
// src/rebirth.ts. A chunk of its own, opened from the garage's Rebuild button.

import '../style.rebirth.css';
import { icon } from './icons';
import { t } from '../i18n';
import { tl, type LateKey } from '../i18n/late';
import { rebirthPaint, rebuildNow, type Rebuilt } from '../rebirth';
import { canRebuild, rebirthNeed } from '../rebirthRule';
import { giftsAt, sealHtml, type Metal } from '../rebirthGifts';
import { PAINTS } from '../shop';
import { TIERS } from '../sim/ladder';
import { stageName, tierName } from '../names';
import type { Save } from '../meta';
import * as funnel from '../funnel';
import { sfx } from './audio';
import { need } from './dom';

// the rebuild's paints are all reborn ones, named in the late table. Not view/shop.ts's paintName: importing
// the garage chunk from this one split i18n and names out of the first screen (0.6 kB, 3.3.109).
const paintName = (i: number): string => tl(`paint${i}` as LateKey);

const hex = (c: number) => `#${c.toString(16).padStart(6, '0')}`;
/** Pay multipliers go out as text: `num` would round 1.45 to 1. */
const times = (k: number) => k.toFixed(2);

/** The rebuild paint drawn big: the body, the ride and the stripe, as the garage's swatch draws them. */
function swatch(i: number): string {
  const p = PAINTS[i];
  if (!p) return '';
  return `<span class="rbsw" style="background:linear-gradient(135deg, ${hex(p.body)} 0 55%, ${hex(p.ride)} 55%)"><i style="background:${hex(p.mark)}"></i></span>`;
}

const metalName = (m: Metal): string => tl(`rbM_${m}` as LateKey);

/** T07: the seal's line, which names its metal from the fifth rebuild on (src/rebirthGifts.ts). */
function sealLine(n: number): string {
  const g = giftsAt(n);
  if (g.metal === 'plain') return tl('rbBadge', { n });
  return `${tl('rbBadge', { n })} · ${tl(g.stars > 0 ? 'rbSealStar' : 'rbSeal', { metal: metalName(g.metal), n: g.stars })}`;
}

/** The frame's row, on the rebuild that first gives a frame or changes its metal. */
const frameRow = (n: number): string => {
  const g = giftsAt(n);
  return g.newFrame
    ? `<span class="rbfr fr-${g.metal}">${n}</span><span>${tl('rbFrame', { metal: metalName(g.metal) })}</span>`
    : '';
};

/** What the next rebuild gives: the badge, the pay, and a paint (the first four) or a frame (from the fifth). */
function gets(save: Save): string {
  const n = save.reborn + 1;
  const paint = rebirthPaint(n);
  const pay = times(giftsAt(n).pay);
  const fr = frameRow(n);
  return `<div class="rbgets"><div class="cuphead">${tl('rbGet')}</div>
    <div class="rbrow">${sealHtml(n)}<span>${sealLine(n)}</span></div>
    <div class="rbrow"><span class="rbx">×${pay}</span><span>${tl('rbPay', { x: pay })}</span></div>
    ${paint >= 0 ? `<div class="rbrow">${swatch(paint)}<span>${tl('rbPaint', { name: paintName(paint) })}</span></div>` : ''}
    ${fr ? `<div class="rbrow">${fr}</div>` : ''}</div>`;
}

/**
 * Open the rebuild over the app. `back` redraws what opened it (the garage) when the player says not yet;
 * `done` is called after the ceremony's Ride: the career is new and the caller takes it to the title card.
 */
export function openRebirth(save: Save, back: () => void, done: () => void): void {
  const app = document.getElementById('app') ?? document.body;
  const el = document.createElement('div');
  el.className = 'overlay subpage rebirth';
  const close = () => {
    el.remove();
    back();
  };
  const ready = canRebuild(save);
  const top = TIERS.length - 1;
  el.innerHTML = `<div class="card"><div class="ghead"><h2>${tl('rbHead')}</h2>
    <button class="back">${icon('left')} ${t('back')}</button></div>
    <p class="rbbody">${tl('rbBody', { stage: stageName(0, 0, 0, save.reborn + 1) })}</p><p class="rbkeep">${tl('rbKeep')}</p>${gets(save)}
    ${ready ? `<button class="primary rbgo">${tl('rbGo')}</button>` : `<div class="rbneed">${icon('lock')} ${tl('rbNeed', { tier: tierName(top), n: rebirthNeed(save) })}</div>`}</div>`;
  need<HTMLButtonElement>(el, '.back').onclick = close;
  el.onclick = (e) => {
    if (e.target === el) close();
  };
  const go = el.querySelector<HTMLButtonElement>('.rbgo');
  if (go) go.onclick = () => sure(el, save, close, done);
  app.appendChild(el);
  funnel.event('rebirth_open', { ready, reborn: save.reborn, endless: save.endless, cash: save.cash });
}

/** The second tap: everything is wiped, so it is asked once more in words. */
function sure(el: HTMLElement, save: Save, close: () => void, done: () => void): void {
  const card = el.querySelector('.card') as HTMLElement;
  card.innerHTML = `<h2>${tl('rbHead')}</h2><p class="rbbody">${tl('rbSure')}</p>
    <button class="primary rbyes">${tl('rbYes')}</button><button class="back rbno">${tl('rbNo')}</button>`;
  need<HTMLButtonElement>(card, '.rbno').onclick = close;
  need<HTMLButtonElement>(card, '.rbyes').onclick = () => {
    const r = rebuildNow(save);
    if (!r) return close();
    el.onclick = null;
    ceremony(card, r, done, el);
  };
}

/** The ceremony: the seal stamps down, the pay counts up, the paint slides in, then Ride. */
function ceremony(card: HTMLElement, r: Rebuilt, done: () => void, el: HTMLElement): void {
  el.classList.add('show');
  card.innerHTML = `<div class="rbrays"></div><h2 class="win rbtitle">${tl('rbDone')}</h2>
    <div class="rbstamp">${sealHtml(r.n)}</div><div class="rbline rb1">${sealLine(r.n)}</div>
    <div class="rbline rb2"><s>×${times(r.was)}</s> <span class="rbx">×${times(r.pay)}</span></div>
    ${r.paint >= 0 ? `<div class="rbline rb3">${swatch(r.paint)}<span>${paintName(r.paint)}</span></div>` : ''}
    ${frameRow(r.n) ? `<div class="rbline rb3">${frameRow(r.n)}</div>` : ''}
    <button class="primary rbride">${tl('rbRide')} ${icon('play')}</button>`;
  sfx.fanfare();
  need<HTMLButtonElement>(card, '.rbride').onclick = () => {
    el.remove();
    done();
  };
}
