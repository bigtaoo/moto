// G11: the gear store's page. Whatever is worth doing now is the one green button: merge all there is to merge, then
// wear what came out of it, then the slot's next level. Below it the six places, the piece looked at, and the
// backpack. All of it is read from src/lab/gear, the same the race is given.

import { gameNow } from '../../clock';
import { money, num, t } from '../../i18n';
import { className, coreWord, listed, wordsOf } from '../../i18n/lab';
import type { GearKey } from '../../i18n/lab/gear/en.gear';
import type { Add, Host } from '../../lab/core/dept';
import { powers } from '../../lab/core/power';
import { classOf } from '../../lab/core/price';
import { lab } from '../../lab/core/run';
import { lineOf, mainOf, type Piece, unpack } from '../../lab/gear/piece';
import * as R from '../../lab/gear/rules';
import { less, outfitAdd, setAdd, setCounts } from '../../lab/gear/stats';
import { collect, roomOf, type Store, storeOf, waitingOf, wornOf } from '../../lab/gear/store';
import { CHARM_AT, MERGE, REROLL_GROWS, SET_TIERS, SETS, SLOTS } from '../../lab/gear/table';
import type { Save } from '../../meta';
import { icon } from '../icons';
import { after, inTurn, soon } from '../inTurn';
import { focusOn, patch, taps } from '../patch';
import { patchParts } from '../patchParts';
import { openPage } from '../subpage';
import { bulkOf } from './bulk';
import { most, one } from './figures';
import { pieceTile, setArt } from './gearArt';
import { mark, toBench } from './look';
import { openShop, shopChip } from './shopChip';
import { short } from './short';
import { sure } from './sure';

const w = wordsOf<GearKey>('gear');
type Key = Exclude<keyof Add, 'knack' | 'perk2'>;

/** A number as the player reads it: permille as percent, thousandths of a m/s as km/h, hours as they are. */
export function shown(key: string, n: number): string {
  if (key === 'top') return `+${one(n * 0.0036)} ${t('kmh')}`;
  return key === 'idle' ? `+${one(n)}` : `+${most(n / 10, 2)}%`;
}
const label = (key: string): string =>
  key === 'top' ? t('upTop') : key === 'steer' ? t('upSteer') : w(key as Exclude<Key, 'top' | 'steer' | 'boxCards'>);

/** What an Add says, attack and defence as one where they are the same. */
export function parts(a: Add): { key: string; n: number }[] {
  const { attack, defence, ...rest } = a;
  const pair =
    attack && attack === defence
      ? [{ key: 'both', n: attack }]
      : [
          { key: 'attack', n: attack ?? 0 },
          { key: 'defence', n: defence ?? 0 },
        ];
  return [...pair, ...Object.entries(rest).map(([key, n]) => ({ key, n: n as number }))].filter((x) => x.n);
}
const said = (a: Add, ...also: string[]): string =>
  listed([...parts(a).map((x) => `${label(x.key)} <b>${shown(x.key, x.n)}</b>`), ...also]);

const tag = (p: Piece): string => `<em class="gq q${p.q}">${w(`q${p.q}` as GearKey)}</em>`;
const nameOf = (p: Piece): string => listed([w(SLOTS[p.slot]), w(`q${p.q}` as GearKey), w(SETS[p.set])]);

/** What the page's green button does now; the bench has it when there is nothing to pick up. */
export const goal = (s: Store): 'merge' | 'wear' | null =>
  R.merges(s) ? 'merge' : R.betters(s).length ? 'wear' : null;

/** The strip on top. Merging is drawn: three squares, an arrow, the better one. */
export function barHtml(save: Save): string {
  const s = storeOf(save);
  const what = goal(s);
  if (!what) return '';
  if (what === 'wear')
    return `<div class="geshow">${R.betters(s)
      .slice(0, MERGE)
      .map((i) => pieceTile(i, bestOf(s, i)))
      .join('')}</div><button class="primary gego">${w('wearBest')}</button>`;
  const p = R.firstMerge(s) as Piece;
  const from = pieceTile(p.slot, p).repeat(MERGE);
  return `<div class="geshow">${from}<b>${icon('right')}</b>${pieceTile(p.slot, { ...p, q: p.q + 1 })}<small>×${num(R.merges(s))}</small></div><p>${w('rule')}</p><button class="primary gego">${w('mergeAll')}</button>`;
}
const bestOf = (s: Store, slot: number): Piece | null => unpack(s.bag[R.betterFor(s, slot)]);

/** The six places. */
export function railHtml(save: Save, at: R.At): string {
  const s = storeOf(save);
  const better = R.betters(s);
  return wornOf(s)
    .map((p, i) => {
      const on = at === `w${i}`;
      const name = p ? nameOf(p) : w(SLOTS[i]);
      return `<button class="geslot${on ? ' on' : ''}${better.includes(i) ? ' has' : ''}" data-at="w${i}" aria-pressed="${on}" aria-label="${name}">${pieceTile(i, p)}<small>${s.lv[i]}</small></button>`;
    })
    .join('');
}

/** Two numbers with an arrow, the second in green, or red when it is less. */
const turn = (was: string, will: string, down = false): string =>
  was === will ? was : `${was} <i>→</i> <u${down ? ' class="down"' : ''}>${will}</u>`;

/** The main numbers, and with `next` levels more. */
function mains(p: Piece, lv: number, next: number): string {
  const now = mainOf(p.slot, p.q, lv);
  const then = mainOf(p.slot, p.q, lv + next);
  return Object.entries(then)
    .map(([k, n]) => {
      const was = (now[k as Key] as number | undefined) ?? 0;
      return `<li><span>${label(k)}</span><b>${turn(shown(k, was), shown(k, n as number))}</b></li>`;
    })
    .join('');
}

/** The lines, each with its way to be rolled again. */
function lines(save: Save, p: Piece): string {
  const cash = R.rollPrice(save, p);
  const off = save.cash < cash ? ' disabled' : '';
  return p.lines
    .map(
      (l, i) =>
        `<li class="geline"><span>${said(lineOf(l, p.q))}</span><button class="geroll" data-i="${i}"${off}>${w('again')}<small>${money(cash)}</small>${short(save, cash)}</button></li>`,
    )
    .join('');
}

/** The piece's set: how many of it are worn, and what two, four and six of them do. */
function setHtml(s: Store, p: Piece): string {
  const n = setCounts(wornOf(s))[p.set];
  const id = SETS[p.set];
  const tiers = [...SET_TIERS].reverse().map((x) => {
    const all = said(setAdd(id, x.n), ...(x.n === CHARM_AT ? [w('charm')] : []));
    return `<li class="${n >= x.n ? 'on' : ''}"><em>${x.n}</em><span>${all}</span></li>`;
  });
  return `<div class="gesets"><div class="gesetname">${setArt(id)}<b>${w(id)}</b><span>${n}/${SLOTS.length}</span></div><ul>${tiers.join('')}</ul></div>`;
}

const powerLine = (save: Save, more: Add): string => {
  const [was, will] = powers(lab, save, gameNow(), more);
  return `<p class="gepower"><span>${coreWord('power')}</span><b>${turn(num(was), num(will), will < was)}</b></p>`;
};

/** A worn piece's slot: its level, and the ways to raise it. Green only when the strip has nothing. */
function levels(save: Save, s: Store, slot: number): string {
  const main = goal(s) ? 'geup' : 'primary geup';
  const head = `<p class="gelv"><b>${w('slotLevel', { n: s.lv[slot] })}</b> <span>${w('keeps')}</span></p>`;
  const next = R.levelsAhead(save, slot, 1);
  if (!next.n)
    return `${head}<button class="${main}" disabled>${w('classTop', { c: className(classOf(save)) })}</button>`;
  const button = (n: number, cash: number, cls: string): string =>
    `<button class="${cls}" data-n="${n}"${save.cash < cash ? ' disabled' : ''}>${n === 1 ? w('up') : cls.includes('geall') ? coreWord('most', { n: num(n) }) : `+${n}`}<small>${money(cash)}</small>${short(save, cash)}</button>`;
  const ten = R.levelsAhead(save, slot, R.AT_ONCE);
  // P12: as many as there is cash for, by the ten or, where they are too dear, in their place
  const all = R.levelsFor(save, slot);
  const less = all.n > 1 && all.n < ten.n;
  const more = less || all.n > ten.n ? button(all.n, all.cost.cash ?? 0, 'geup geall') : '';
  const several = `${ten.n > 1 && !less ? button(ten.n, ten.cash, 'geup') : ''}${more}`;
  const bag = shopChip(save.cash < (ten.n > 1 && !less ? ten.cash : next.cash));
  return `${head}<div class="gebuttons">${button(1, next.cash, main)}${bag}${several && `<div class="labbulk">${several}</div>`}</div>`;
}

/** The piece looked at. `fresh`: it has just been made. */
export function benchHtml(save: Save, at: R.At, fresh = false): string {
  const s = storeOf(save);
  const p = R.pieceAt(s, at);
  const slot = p?.slot ?? R.numberAt(at);
  const worn = at[0] === 'w';
  if (!p)
    return `<div class="gehead">${pieceTile(slot, null, 'big')}<div><b>${w(SLOTS[slot])}</b><p class="genote">${w('empty')}</p></div></div>`;
  const next = worn ? R.levelsAhead(save, slot, 1).n : 0;
  const lv = s.lv[slot];
  const now = wornOf(s);
  const swap = less(
    outfitAdd(
      now.map((x, i) => (i === slot ? p : x)),
      s.lv,
    ),
    outfitAdd(now, s.lv),
  );
  const more = worn ? less(mainOf(slot, p.q, lv + next), mainOf(slot, p.q, lv)) : swap;
  const merge = R.partners(s, at) ? `<button class="gemerge">${w('mergeThis')}</button>` : '';
  const wear = `<button class="${goal(s) ? '' : 'primary '}gewear">${w('wear')}</button>`;
  return `<div class="gehead${fresh ? ' fresh' : ''}">${pieceTile(slot, p, 'big')}<div><b>${w(SLOTS[slot])}</b>${tag(p)}${worn ? `<em class="geworn">${w('worn')}</em>` : ''}</div></div>
    <div class="gedo">${worn ? levels(save, s, slot) : ''}<div class="gebuttons">${worn ? '' : wear}${merge}</div></div>
    <div class="gewhat"><ul class="genums">${mains(p, lv, next)}${lines(save, p)}</ul>${p.lines.length ? `<div class="labpair"><p class="genote">${w('dearer', { n: Math.round((REROLL_GROWS - 1) * 100) })}</p>${shopChip(save.cash < R.rollPrice(save, p))}</div>` : ''}${powerLine(save, more)}${setHtml(s, p)}</div>`;
}

/** The backpack, the best first; what waits outside is a number until there is room. */
export function bagHtml(save: Save, at: R.At): string {
  const s = storeOf(save);
  const room = roomOf(save);
  const wait = waitingOf(save);
  const tiles = s.bag
    .slice(0, room)
    .map((n, i) => ({ i, p: unpack(n) as Piece }))
    .sort((a, b) => b.p.q - a.p.q || a.p.slot - b.p.slot || a.p.set - b.p.set || a.i - b.i)
    .map(({ i, p }) => {
      const on = at === `b${i}`;
      return `<button class="gepiece${on ? ' on' : ''}" data-at="b${i}" aria-pressed="${on}" aria-label="${nameOf(p)}">${pieceTile(p.slot, p)}</button>`;
    });
  const head = `<div class="cuphead">${w('bag')} <span>${Math.min(room, s.bag.length)}/${room}</span>${wait ? `<em>${w('waiting', { n: wait })}</em>` : ''}</div>`;
  return (
    head + (tiles.length ? `<div class="gegrid">${tiles.join('')}</div>` : `<p class="genote">${w('bagEmpty')}</p>`)
  );
}

/** The place to look at first: the lowest worn, or the first there is. */
function start(s: Store): R.At {
  const worn = wornOf(s);
  const at = worn.reduce((m, p, i) => (p && (m < 0 || p.q < (worn[m]?.q ?? 0)) ? i : m), -1);
  return at >= 0 ? `w${at}` : s.bag.length ? 'b0' : 'w0';
}

export function open(host: Host): void {
  const save = host.save as Save;
  if (collect(save)) host.changed();
  let at = start(storeOf(save));
  const { el } = openPage(
    host.app,
    wordsOf<'gear'>('lobby')('gear'),
    '<div class="gebar"></div><div class="gerail"></div><div class="gebench"></div><div class="gebag"></div>',
  );
  el.classList.add('gearpage');
  const pane = el.querySelector('.pbody') as HTMLElement;
  const [bar, rail, bench, bag] = [...pane.children] as HTMLElement[];

  /** A button did its work: store it, show it. Focus stays with the button, or goes to the green one. */
  const did = (to: R.At, fresh = false, ...back: string[]): void => {
    at = to;
    host.changed();
    soon(() => {
      mark(rail, at, 'at');
      void inTurn(pane, [() => look(fresh, '.gedo'), top, slots, store]);
      focusOn(el, ...(back.length ? back : ['.primary']));
      // back to the top, wherever the page was scrolled to: the next green button, and the piece just made under it
      if (fresh) after(() => (pane.scrollTop = 0));
    });
  };
  const top = (): void => patch(bar, barHtml(save));
  const slots = (): void => patch(rail, railHtml(save, at));
  // the head and the buttons, then what it does: a part to a frame, and what was pressed first (X06)
  let due = true; // on opening, what is owned comes after the bench and not along with it
  const look = (fresh = false, first = '.gehead'): void =>
    void patchParts(bench, benchHtml(save, at, fresh), { lists: '.gewhat', first }).then(() => {
      if (due) store();
      due = false;
    });
  // another piece may be looked at before the last of them is there
  const store = (): void =>
    void patchParts(bag, bagHtml(save, at), { lists: '.gegrid', few: 6 }).then(() => mark(bag, at, 'at'));
  taps(pane, {
    '[data-at]': (b) => {
      at = b.dataset.at as R.At;
      look();
      for (const e of [rail, bag]) mark(e, at, 'at');
      focusOn(el, `[data-at="${at}"]`);
      if (at[0] === 'b') toBench(bench, 'nearest');
    },
    '.gego': () => {
      if (goal(storeOf(save)) === 'merge') {
        const got = R.mergeAll(save);
        if (got) did(got.at, true);
        return;
      }
      const slot = R.betters(storeOf(save))[0];
      if (R.wearBest(save)) did(`w${slot}`, true);
    },
    '.labshop': () => openShop(host, () => void inTurn(pane, [look, top, slots, store])),
    '.gemerge': () => {
      const got = R.mergeOne(save, at);
      if (got) did(got.at, true);
    },
    '.gewear': () => {
      const slot = R.pieceAt(storeOf(save), at)?.slot;
      if (R.wear(save, R.numberAt(at))) did(`w${slot as number}`, true);
    },
    '.geup': (b) => {
      const one = b.dataset.n === '1';
      const n = one ? 1 : bulkOf(b);
      // after several the focus never lands on the price of one more, which would buy at a press
      if (n && R.enhance(save, R.numberAt(at), n))
        did(at, false, ...(one ? ['.geup', '.primary'] : ['.geup:not([data-n="1"])', `[data-at="${at}"]`]));
    },
    '.geroll': (b) => {
      const p = R.pieceAt(storeOf(save), at);
      if (!p || !sure(b, `<small>${money(R.rollPrice(save, p))}</small>`)) return;
      const i = Number(b.dataset.i);
      if (R.reroll(save, at, i)) did(at, false, `.geroll[data-i="${i}"]`, '.primary');
    },
  });
  const places = (): void =>
    void patchParts(rail, railHtml(save, at), { few: 3 }).then(() => {
      mark(rail, at, 'at');
      look();
    });
  soon(() => void inTurn(pane, [top, places]));
}
