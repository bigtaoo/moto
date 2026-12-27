// G15: the flea market's page: six stalls under their awnings, each with what lies on it and what it costs, and
// under them the way to new goods today. The rules are src/lab/market/rules.ts; how cards and crates look is the
// test bay's (./boxArt.ts), gear the gear store's, looks the garage's.

import '../../style.box.css';
import '../../style.market.css';
import { gameNow, holding } from '../../clock';
import { cue } from '../../cues';
import { money, num, t } from '../../i18n';
import { loadWords, wordsOf } from '../../i18n/lab';
import type { BoxKey } from '../../i18n/lab/box/en.box';
import type { GearKey } from '../../i18n/lab/gear/en.gear';
import type { LobbyKey } from '../../i18n/lab/lobby/en.lobby';
import type { MarketKey } from '../../i18n/lab/market/en.market';
import { tl } from '../../i18n/late';
import type { Host } from '../../lab/core/dept';
import { coreOf } from '../../lab/core/state';
import { nameOf } from '../../lab/crew/rules';
import { unpack } from '../../lab/gear/piece';
import { SETS, SLOTS } from '../../lab/gear/table';
import { buy, costOf, freeCash, redraw, redrawCost, redrawGrows, visit } from '../../lab/market/rules';
import type { Good, Stock } from '../../lab/market/stock';
import { FREE_AT } from '../../lab/market/table';
import { MOST_STARS, STAR_CARDS, starsOf } from '../../lab/mods/stars';
import type { Save } from '../../meta';
import { icon } from '../icons';
import { artOf, lookName, swatch } from '../lookArt';
import { loadRivals } from '../rivalsLoad';
import { keepFocus, taps } from '../patch';
import { patchParts } from '../patchParts';
import { openPage } from '../subpage';
import { soon } from '../inTurn';
import { fill } from '../thumbsLater';
import { crate, thingHtml, wantsRivals } from './boxArt';
import { portrait } from './crewArt';
import { pieceTile } from './gearArt';
import { adOpen, noAd, offer, watch } from './labAd';
import { openShop, shopChip } from './shopChip';
import { short } from './short';
import { sure } from './sure';

const w = wordsOf<MarketKey>('market');
const place = wordsOf<LobbyKey>('lobby');
const boxWord = wordsOf<BoxKey>('box');
const gearWord = wordsOf<GearKey>('gear');
const DAY = 86_400_000;

/** `later`: the picture is ../thumbsLater.ts's to put in. */
const plate = (art: string, say: string, later = ''): string =>
  `<span class="boxart"${later ? ` data-art="${later}"` : ''}>${art}</span><span class="boxsay">${say}</span>`;

/** What lies on a stall: its picture, how much of what, and what it is for. */
export function goodHtml(save: Save, g: Good): string {
  if (g.k === 'cash') return thingHtml(save, { cash: freeCash(save) });
  if (g.k === 'iron') return plate(crate('iron', 'shut'), `<span>${boxWord('iron')}</span><em>${place('box')}</em>`);
  if (g.k === 'look') {
    const look = { k: g.w, i: g.i };
    const pic = g.w === 'paint' ? swatch(g.i) : '';
    return plate(pic, `<span>${lookName(g.w, g.i)}</span><em>${t('garage')}</em>`, artOf(look));
  }
  if (g.k === 'gear') {
    const p = unpack(g.g);
    if (!p) return '';
    const what = `${gearWord(`q${p.q}` as GearKey)} · ${gearWord(SETS[p.set])}`;
    return plate(pieceTile(p.slot, p), `<span>${gearWord(SLOTS[p.slot])}</span><em>${what}</em>`);
  }
  if (g.id[0] !== 'm') return thingHtml(save, { cards: { [g.id]: g.n } }, true);
  const id = Number(g.id[1]);
  const s = starsOf(save, g.id);
  const far = `${icon('star')}${s + 1} · ${num(coreOf(save).cards[g.id] ?? 0)} / ${num(STAR_CARDS[s - 1])}`;
  return plate(
    portrait(id, true),
    `<b>+${num(g.n)}</b><span>${nameOf(id)}</span>${s < MOST_STARS ? `<em>${far}</em>` : ''}`,
  );
}

/** The mark on an empty stall can hold the focus (X03): what was just bought there is where the keyboard stays. */
function stallHtml(save: Save, s: Stock, i: number, just: boolean): string {
  const g = s.goods[i];
  const free = i === FREE_AT;
  const cash = costOf(save, i, g);
  const foot = s.sold.includes(i)
    ? `<strong tabindex="0" data-i="${i}" class="mkgone${just ? ' just' : ''}">${w(free ? 'took' : 'gone')}</strong>`
    : `<button class="${free ? 'primary' : 'x2'} mkbuy" data-i="${i}"${save.cash < cash ? ' disabled' : ''}>${free ? w('free') : money(cash)}${short(save, cash)}</button>`;
  return `<li class="mkstall${free ? ' free' : ''}${s.sold.includes(i) ? ' sold' : ''}"><div class="mkgood">${goodHtml(save, g)}</div>${foot}</li>`;
}

/** The whole page's inside; `just` is the stall something was taken from a moment ago. */
export function marketHtml(save: Save, s: Stock, now: number, ad: boolean, just = -1): string {
  const wait = holding()
    ? w('held')
    : w('fresh', { n: num(Math.max(1, Math.ceil(((s.day + 1) * DAY - now) / 3_600_000))) });
  const cost = redrawCost(save, s);
  const dear = Math.max(cost, ...s.goods.map((g, i) => (s.sold.includes(i) ? 0 : costOf(save, i, g))));
  return (
    `<div class="mktop">${wait}</div>` +
    `<ul class="mkstalls">${s.goods.map((_, i) => stallHtml(save, s, i, i === just)).join('')}</ul>` +
    `<div class="mkmore"><div class="labpair"><button class="x2 mkdraw"${save.cash < cost ? ' disabled' : ''}>${w('redraw')} <b>${money(cost)}</b>${short(save, cost)}</button>${shopChip(save.cash < dear)}</div>${
      ad
        ? `<button class="x2 mkad" aria-label="${w('redraw')} (${tl('watchAd')})">${icon('play')} ${w('redraw')}</button>`
        : ''
    }</div>${noAd('market_draw')}<p class="mknote">${w('dearer', { n: num(Math.round((redrawGrows(save) - 1) * 100)) })}</p>`
  );
}

export function open(host: Host): void {
  const save = host.save as Save;
  const page = openPage(host.app, place('market'), '');
  page.el.classList.add('marketpage');
  const body = page.el.querySelector<HTMLElement>('.pbody');
  if (!body) return;
  const asked = new Set<string>();
  /** An ad is running: nothing is drawn under it, so nothing can be bought. */
  let busy = false;
  /** What lies there, as it was drawn. */
  let seen: Stock;

  /** Words and pictures of other departments, fetched when something on a stall wants them. */
  function fetchFor(s: Stock): void {
    const late: Promise<void>[] = [];
    const want = (what: string, get: () => Promise<void>): void => {
      if (asked.has(what)) return;
      asked.add(what);
      late.push(get());
    };
    if (s.goods.some((g) => g.k === 'iron')) want('box', () => loadWords('box'));
    if (s.goods.some((g) => g.k === 'gear')) want('gear', () => loadWords('gear'));
    if (s.goods.some((g) => g.k === 'cards' && wantsRivals(g.id))) want('rivals', loadRivals);
    // one draw for all of them: each draws the whole page again
    if (late.length) void Promise.all(late).then(() => busy || draw());
  }

  function draw(just = -1): void {
    if (!body) return;
    const now = gameNow();
    const { stock, fresh } = visit(save, now);
    if (fresh) host.changed(); // what was seen is what will be there after a reload
    const ad = adOpen(save, 'market_draw');
    if (ad) offer('market_draw');
    seen = stock;
    void patchParts(body, marketHtml(save, stock, now, ad, just), {
      lists: '.mkstalls',
      first: just < 0 ? '.mkdraw' : `[data-i="${just}"]`,
    }).then(() => fill(body, 0xf2c230));
    fetchFor(stock);
  }
  const done = (ok: boolean, i = -1): void => {
    if (ok) cue('coin');
    host.changed(); // also when it came to nothing: midnight may have put new goods there
    soon(() => {
      draw(ok ? i : -1);
      // never on Back, which would leave, nor on the next price, which would buy (X03)
      keepFocus(page.el, i < 0 ? '.mkdraw' : `.mkgone[data-i="${i}"]`, '.back');
    });
  };
  taps(body, {
    '.mkbuy': (b) => {
      const i = Number(b.dataset.i);
      done(buy(save, i, seen.goods[i]), i);
    },
    '.mkdraw': (b) => {
      if (sure(b, `<b>${money(redrawCost(save, seen))}</b>`)) done(redraw(save, seen));
    },
    '.labshop': () => openShop(host, draw),
    '.mkad': async () => {
      busy = true;
      const ok = await watch(save, 'market_draw', body, () => redraw(save, seen, true));
      busy = false;
      done(ok);
    },
  });
  // what lies there is made up in one task, and drawn in the next (X06)
  soon(() => {
    if (visit(save, gameNow()).fresh) host.changed();
    soon(draw);
  });
}
