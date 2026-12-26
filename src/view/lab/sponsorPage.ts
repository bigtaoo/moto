// G08: the sponsors' page: the purse, the board of contracts and the six of them with how they think of the player.

import { gameNow } from '../../clock';
import { cue } from '../../cues';
import { money, num } from '../../i18n';
import { className, wordsOf } from '../../i18n/lab';
import type { LobbyKey } from '../../i18n/lab/lobby/en.lobby';
import { tl } from '../../i18n/late';
import { contractSlots } from '../../lab/archive/levels';
import type { Host, LabSave } from '../../lab/core/dept';
import { classOf } from '../../lab/core/price';
import { can } from '../../lab/core/wallet';
import { type Board, boardAt, swapCost } from '../../lab/sponsor/board';
import { cashOf } from '../../lab/sponsor/pay';
import { doneBy } from '../../lab/sponsor/record';
import { swapDeal } from '../../lab/sponsor/rules';
import {
  BOARD,
  type Deal,
  type DealKind,
  goalOf,
  IDLE,
  REP_GIFT,
  repAt,
  SIGNS_AT,
  TOP_REP,
} from '../../lab/sponsor/terms';
import { SPONSOR_HATS, SPONSOR_PAINTS } from '../../wardrobe';
import { icon } from '../icons';
import { lookName, lookPlace } from '../lookArt';
import { keepFocus, taps } from '../patch';
import { patchParts } from '../patchParts';
import { openPage } from '../subpage';
import { soon } from '../inTurn';
import { fill } from '../thumbsLater';
import { adOpen, noAd, offer, watch } from './labAd';
import { openShop, shopChip } from './shopChip';
import { short } from './short';
import { extraText, goalText, mark, spbar, w } from './sponsorArt';
import { NAMES } from './sponsorNames';
import { purseHtml, wirePurse } from './sponsorPurse';
import { sure } from './sure';

function deal(save: LabSave, d: Deal, cost: number, free: boolean): string {
  const all = goalOf(d);
  return (
    `<li class="spdeal">${mark(d.s)}<div><b>${goalText(d)}</b>` +
    `<span class="spprog">${spbar(d.p, all)}<em>${num(d.p)} / ${num(all)}</em></span>` +
    `<span class="sppay"><span class="spcash">${money(cashOf(save, d))}</span><span>${extraText(d)}</span></span></div>` +
    `<div class="spswaps"><div class="labpair"><button class="x2" data-swap="${d.k}"${can(save, { cash: cost }) ? '' : ' disabled'}>${w('swap', { n: money(cost) })}${short(save, cost)}</button>${shopChip(save.cash < cost)}</div>` +
    (free ? `<button class="x2" data-free="${d.k}">${icon('play')} ${tl('adSwap')}</button>` : '') +
    '</div></li>'
  );
}

function board(save: LabSave, b: Board): string {
  const cost = swapCost(save, b);
  const free = adOpen(save, 'deal_swap'); // one a day (design §5.5)
  if (free) offer('deal_swap');
  const empty = Math.max(0, contractSlots(save) - b.deals.length);
  return (
    `<div class="cuphead">${w('board')}</div><ul class="spboard">${b.deals.map((d) => deal(save, d, cost, free)).join('')}` +
    `${`<li class="spdeal none">${w('tomorrow')}</li>`.repeat(empty)}</ul>${noAd('deal_swap')}` +
    `<div class="spnote">${w('left', { n: num(BOARD.perDay - b.filled) })}</div>`
  );
}

/** What reputation gives next, or everything it gave. */
function gift(s: number, lv: number): string {
  if (lv >= TOP_REP) return `<span class="spface">${icon('star')} ${w('face', { name: NAMES[s] })}</span>`;
  const [at, art, name] =
    lv < REP_GIFT.paint
      ? [REP_GIFT.paint, lookPlace({ k: 'paint', i: SPONSOR_PAINTS[s] }), lookName('paint', SPONSOR_PAINTS[s])]
      : lv < REP_GIFT.hat
        ? [REP_GIFT.hat, lookPlace({ k: 'hat', i: SPONSOR_HATS[s] }), lookName('hat', SPONSOR_HATS[s])]
        : [REP_GIFT.title, icon('star'), w('face', { name: NAMES[s] })];
  return `<span class="spgift"><b>${num(at)}</b>${art}<span>${name}</span></span>`;
}

function sponsor(save: LabSave, s: number, done: number): string {
  const head = `${mark(s)}<div><b>${NAMES[s]}</b><q>${w(`s${s}` as 's0')}</q>`;
  if (classOf(save) < SIGNS_AT[s])
    return `<li class="spcard shut">${head}<small>${icon('lock')} ${w('signs', { c: className(SIGNS_AT[s]) })}</small></div></li>`;
  const { lv, have, cost } = repAt(done);
  return (
    `<li class="spcard">${head}<small>${w('rep', { n: lv, m: TOP_REP })}</small>` +
    `${cost ? spbar(have, cost) : spbar(1, 1)}${gift(s, lv)}</div></li>`
  );
}

const body = (save: LabSave): string => {
  const done = doneBy(save);
  return (
    purseHtml(save) +
    board(save, boardAt(save, gameNow())) +
    `<div class="cuphead">${w('them')}</div>` +
    `<div class="spnote">${w('perk', { n: IDLE.perRep * 100 })}</div>` +
    `<ul class="spcards">${done.map((n, s) => sponsor(save, s, n)).join('')}</ul>`
  );
};

export function open(host: Host): void {
  const { app, save } = host;
  const page = openPage(app, wordsOf<LobbyKey>('lobby')('sponsor'), '');
  page.el.classList.add('sponsorpage');
  const at = page.el.querySelector<HTMLElement>('.pbody');
  if (!at) return;
  let up = false;
  const draw = (first = ''): void => {
    void patchParts(at, body(save), {
      lists: '.spcards, .spboard',
      first,
      each: () => wirePurse(at, host, () => draw()),
    }).then(() => fill(at, 0));
    // what was taken is gone, with the button that took it; a contract swapped leaves its button to the next one
    if (up) keepFocus(page.el, '[data-swap]', '.back');
    up = true;
  };
  const swapped = (ok: boolean): void => {
    if (ok) cue('coin');
    host.changed();
    soon(() => draw('[data-swap]'));
  };
  taps(at, {
    '.labshop': () =>
      openShop(host, () => {
        up = false; // the keyboard is in the store, on top: it stays there
        draw();
      }),
    '[data-free]': (b) => {
      const k = b.dataset.free as DealKind;
      void watch(save, 'deal_swap', at, () => swapDeal(save, k, true)).then(swapped);
    },
    '[data-swap]': (b) => {
      if (sure(b, money(swapCost(save, boardAt(save, gameNow()))))) swapped(swapDeal(save, b.dataset.swap as DealKind));
    },
  });
  soon(draw);
}
