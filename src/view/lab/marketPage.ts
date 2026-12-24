// G15: the flea market's page: six stalls under their awnings, each with what lies on it and what it costs, and
// under them the way to new goods today. The rules are src/lab/market/rules.ts; how cards and crates look is the
// test bay's (./boxArt.ts), gear the gear store's, looks the garage's.

import '../../style.box.css';
import '../../style.market.css';
import { countAd, labAdLeft } from '../../adCap';
import { gameNow } from '../../clock';
import { cue } from '../../cues';
import { event } from '../../funnel';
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
import { buy, costOf, freeCash, redraw, redrawCost, visit } from '../../lab/market/rules';
import { type Good, held, type Stock } from '../../lab/market/stock';
import { FREE_AT } from '../../lab/market/table';
import { MOST_STARS, STAR_CARDS, starsOf } from '../../lab/mods/stars';
import type { Save } from '../../meta';
import { dayOf } from '../../metrics';
import { rewardedReady, showRewarded } from '../../platform';
import { icon } from '../icons';
import { lookArt, lookName } from '../lookArt';
import { loadRivals } from '../rivalsLoad';
import { openPage } from '../subpage';
import { crate, thingHtml, wantsRivals } from './boxArt';
import { portrait } from './crewArt';
import { pieceTile } from './gearArt';

const w = wordsOf<MarketKey>('market');
const place = wordsOf<LobbyKey>('lobby');
const boxWord = wordsOf<BoxKey>('box');
const gearWord = wordsOf<GearKey>('gear');
const DAY = 86_400_000;

const plate = (art: string, say: string): string =>
  `<span class="boxart">${art}</span><span class="boxsay">${say}</span>`;

/** What lies on a stall: its picture, how much of what, and what it is for. */
export function goodHtml(save: Save, g: Good): string {
  if (g.k === 'cash') return thingHtml(save, { cash: freeCash(save) });
  if (g.k === 'iron') return plate(crate('iron', 'shut'), `<span>${boxWord('iron')}</span><em>${place('box')}</em>`);
  if (g.k === 'look') {
    const look = { k: g.w, i: g.i };
    return plate(lookArt(look) || icon('star'), `<span>${lookName(g.w, g.i)}</span><em>${t('garage')}</em>`);
  }
  if (g.k === 'gear') {
    const p = unpack(g.g);
    if (!p) return '';
    const what = `${gearWord(`q${p.q}` as GearKey)} · ${gearWord(SETS[p.set])}`;
    return plate(pieceTile(p.slot, p), `<span>${gearWord(SLOTS[p.slot])}</span><em>${what}</em>`);
  }
  if (g.id[0] !== 'm') return thingHtml(save, { cards: { [g.id]: g.n } });
  const id = Number(g.id[1]);
  const s = starsOf(save, g.id);
  const far = `${icon('star')}${s + 1} · ${num(coreOf(save).cards[g.id] ?? 0)} / ${num(STAR_CARDS[s - 1])}`;
  return plate(
    portrait(id, true),
    `<b>+${num(g.n)}</b><span>${nameOf(id)}</span>${s < MOST_STARS ? `<em>${far}</em>` : ''}`,
  );
}

function stallHtml(save: Save, s: Stock, i: number, just: boolean): string {
  const g = s.goods[i];
  const free = i === FREE_AT;
  const cash = costOf(save, i, g);
  const foot = s.sold.includes(i)
    ? `<strong class="mkgone${just ? ' just' : ''}">${w(free ? 'took' : 'gone')}</strong>`
    : `<button class="${free ? 'primary' : 'x2'} mkbuy" data-i="${i}"${save.cash < cash ? ' disabled' : ''}>${free ? w('free') : money(cash)}</button>`;
  return `<li class="mkstall${free ? ' free' : ''}${s.sold.includes(i) ? ' sold' : ''}"><div class="mkgood">${goodHtml(save, g)}</div>${foot}</li>`;
}

/** The whole page's inside; `just` is the stall something was taken from a moment ago. */
export function marketHtml(save: Save, s: Stock, now: number, ad: boolean, just = -1): string {
  const wait =
    held(s, now) && s.day < dayOf(now)
      ? w('held')
      : w('fresh', { n: num(Math.max(1, Math.ceil(((s.day + 1) * DAY - now) / 3_600_000))) });
  const cost = redrawCost(save, s);
  return (
    `<div class="mktop"><span class="cashline"><b>${money(save.cash)}</b></span><span>${wait}</span></div>` +
    `<ul class="mkstalls">${s.goods.map((_, i) => stallHtml(save, s, i, i === just)).join('')}</ul>` +
    `<div class="mkmore"><button class="x2 mkdraw"${save.cash < cost ? ' disabled' : ''}>${w('redraw')} <b>${money(cost)}</b></button>${
      ad
        ? `<button class="x2 mkad" aria-label="${w('redraw')} (${tl('watchAd')})">${icon('play')} ${w('redraw')}</button>`
        : ''
    }</div><p class="mknote">${w('dearer')}</p>`
  );
}

let offered = false;

export function open(host: Host): void {
  const save = host.save as Save;
  const page = openPage(host.app, place('market'), '');
  page.el.classList.add('marketpage');
  const body = page.el.querySelector<HTMLElement>('.pbody');
  if (!body) return;
  const asked = new Set<string>();
  /** An ad is running: nothing is drawn under it, so nothing can be bought. */
  let busy = false;

  /** Words and pictures of other departments, fetched when something on a stall wants them. */
  function fetchFor(s: Stock): void {
    const want = (what: string, get: () => Promise<void>): void => {
      if (asked.has(what)) return;
      asked.add(what);
      void get().then(() => busy || draw());
    };
    if (s.goods.some((g) => g.k === 'iron')) want('box', () => loadWords('box'));
    if (s.goods.some((g) => g.k === 'gear')) want('gear', () => loadWords('gear'));
    if (s.goods.some((g) => g.k === 'cards' && wantsRivals(g.id))) want('rivals', loadRivals);
  }

  function draw(just = -1): void {
    if (!body) return;
    const now = gameNow();
    const { stock, fresh } = visit(save, now);
    if (fresh) host.changed(); // what was seen is what will be there after a reload
    const ad = rewardedReady() && labAdLeft(save, 'market_draw');
    if (ad && !offered) {
      offered = true;
      event('ad_offer', { placement: 'market_draw' });
    }
    body.innerHTML = marketHtml(save, stock, now, ad, just);
    const done = (ok: boolean, i = -1): void => {
      if (ok) cue('coin');
      host.changed(); // also when it came to nothing: midnight may have put new goods there
      draw(ok ? i : -1);
      page.el.querySelector<HTMLElement>('.back')?.focus({ preventScroll: true });
    };
    body.querySelectorAll<HTMLButtonElement>('.mkbuy').forEach((b) => {
      const i = Number(b.dataset.i);
      b.onclick = () => done(buy(save, i, stock.goods[i]), i);
    });
    const again = body.querySelector<HTMLButtonElement>('.mkdraw');
    if (again) again.onclick = () => done(redraw(save, stock));
    const free = body.querySelector<HTMLButtonElement>('.mkad');
    if (free)
      free.onclick = async () => {
        busy = true;
        body.querySelectorAll<HTMLButtonElement>('button').forEach((b) => (b.disabled = true));
        const paid = await showRewarded('market_draw').catch(() => false);
        busy = false;
        const ok = paid && labAdLeft(save, 'market_draw') && redraw(save, stock, true);
        if (ok) countAd(save, 'market_draw');
        done(ok);
      };
    fetchFor(stock);
  }
  draw();
  page.el.querySelector<HTMLElement>('.back')?.focus({ preventScroll: true });
}
