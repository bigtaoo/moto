// P08: the lobby's two ways into the store. A door among the plates of its last group, like the news
// (./newsDoor.ts); and, the first time the lab stands open, one line over the departments with the starter pack:
// what is in it and its price. The line is there for that one visit (`mon.starterTold`), after that the pack is
// in the store. Neither is there while the platform sells nothing, the line not without a price for the pack, nor
// for a player who has it.

import { t } from '../../i18n';
import { tl } from '../../i18n/late';
import { load } from '../../lazy';
import type { Save } from '../../meta';
import { starterTold } from '../../lab/core/open';
import * as platform from '../../platform';
import { selling } from '../../storeShelf';
import { drawn } from '../drawn';
import { icon } from '../icons';
import { storeSeen, type Via } from '../storeSeen';
import type { TitleCardActions } from '../titleCard';

const page = () => load('store', () => import('../storePage'));

function opens(b: HTMLElement, via: Via, save: Save, on: TitleCardActions, redraw: () => void): void {
  b.onclick = () => {
    if (on.onTitle()) void page().then((m) => m && on.onTitle() && m.openStore(on.app, save, redraw, via));
  };
}

export function storeDoor(body: HTMLElement, save: Save, on: TitleCardActions, redraw: () => void): void {
  if (!platform.payOn() || !selling()) return;
  const groups = body.querySelectorAll('.morebody .grp .tiles');
  const b = document.createElement('button');
  b.className = 'shift shopgo';
  b.innerHTML = `<span>${icon('bag')} ${t('store')}</span>`;
  opens(b, 'lobby', save, on, redraw);
  groups[groups.length - 1]?.append(b);
  storeSeen('lobby');
}

/** The visit the line belongs to, and what it says. */
let visit: { el: HTMLElement; tip: string; price: string } | null = null;

const wanted = (save: Save): boolean => platform.payOn() && selling() && save.mon.starter !== true;

/** Put the line in its slot of the lobby `el`, or leave the slot empty. */
export function starterLine(el: HTMLElement, save: Save, on: TitleCardActions, redraw: () => void): void {
  const slot = el.querySelector('.shopline');
  if (!slot || !wanted(save)) return;
  if (visit?.el === el) {
    const b = document.createElement('button');
    b.innerHTML = `${icon('bag')}<span><b>${tl('starter')}</b><small>${visit.tip}</small></span><em>${visit.price}</em>`;
    opens(b, 'starter', save, on, redraw);
    slot.replaceChildren(b);
    storeSeen('starter');
    return;
  }
  if (save.mon.starterTold) return;
  void load('store', () => import('../storePage'), { loud: false })
    .then((m) => m?.starterSays())
    .then((says) => {
      if (!says || visit?.el === el || !el.isConnected || !on.onTitle() || !wanted(save)) return;
      visit = { el, ...says };
      starterTold(save);
      starterLine(el, save, on, redraw);
      drawn();
    });
}
