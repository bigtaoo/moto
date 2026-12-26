// G14: the trophy room's page: its level and what that gives, the shelf (./trophyShelf.ts), what an old career had
// coming (one tap for all of it), and everything that is counted: rides, weapons, the cups' medals, the feats.

import { type Col, colOf } from '../../col';
import { money, num } from '../../i18n';
import { className, wordsOf } from '../../i18n/lab';
import type { LobbyKey } from '../../i18n/lab/lobby/en.lobby';
import { tl } from '../../i18n/late';
import type { Host, LabSave } from '../../lab/core/dept';
import { classOf, price } from '../../lab/core/price';
import { medalAt, type Owe, type Room, read, standing } from '../../lab/trophy/room';
import { catchUp, claim, counts, stepOf } from '../../lab/trophy/rules';
import {
  bonusAt,
  CLEAN,
  FEATS,
  MASTER_CASH,
  MEDALS,
  RIDE_AT,
  ROADS,
  reached,
  WEAPON_AT,
  WEAPONS,
} from '../../lab/trophy/table';
import { load } from '../../lazy';
import type { Save } from '../../meta';
import { classRoad } from '../../names';
import { rideName } from '../../rideText';
import { icon } from '../icons';
import { drawn } from '../drawn';
import { whenFree } from '../gpuFree';
import { after, inTurn, soon } from '../inTurn';
import { forcedTier } from '../quality';
import { loadRivals } from '../rivalsLoad';
import { patch, tap, taps } from '../patch';
import { openPage } from '../subpage';
import { gearLoad } from '../talk';
import { fill, place } from '../thumbsLater';
import { featText, flatShelf, medal, plaques, trbar, w, weaponName } from './trophyArt';

const head = (s: string): string => `<div class="cuphead">${s}</div>`;

function top(save: LabSave): string {
  const { lv, have, cost } = standing(save);
  const { cash, data } = bonusAt(lv);
  return (
    `<div class="trtop"><b class="trlv">${num(lv)}</b><div><span class="trhead"><b>${w('level', { n: num(lv) })}</b>` +
    `${cost ? `<em>${w('points', { n: num(have), m: num(cost) })}</em>` : icon('star')}</span>${trbar(have, cost)}` +
    `<small>${w('bonus', { a: num(cash / 10), b: num(data / 10) })}</small></div></div>`
  );
}

const owed = (save: LabSave, o: Owe): string =>
  `<div class="trowe"><b>${w('back')}</b><span>${w('backAll', { a: num(o.master), b: num(o.medals), c: num(o.feats) })}</span>` +
  `<button class="primary trtake">${w('take', { n: money(price(save as Save, o.cash)) })}</button></div>`;

/** A line of the lists: a picture, a name, its level and how far the next one is. */
function card(art: string, name: string, at: readonly number[], n: number): string {
  const lv = reached(at, n);
  const next = at[lv];
  const from = lv ? at[lv - 1] : 0;
  return (
    `<li class="trcard">${place(art, 'trpic')}<div><b>${name}</b>` +
    `${next ? trbar(n - from, next - from) : trbar(1, 1)}<small>${next ? `${num(n)} / ${num(next)}` : num(n)}</small></div>` +
    `<b class="trlv${next ? '' : ' max'}">${num(lv)}</b></li>`
  );
}

function rides(save: LabSave, r: Room): string {
  const mine = r.rides.map((n, i) => (n || save.garage.owned.includes(i) ? i : -1)).filter((i) => i >= 0);
  return `<ul class="trlist">${mine.map((i) => card(`r${i}`, rideName(i), RIDE_AT, r.rides[i])).join('')}</ul>`;
}

/** The weapons the player has met; none of them before the first. */
function weapons(r: Room, c: Col, pay: string): string {
  const met = WEAPONS.filter((k) => r.weapons[k] || c.seen.w.includes(k));
  if (!met.length) return '';
  return (
    `${head(tl('bkW'))}<div class="trnote">${w('weaponHow', { n: pay })}</div>` +
    `<ul class="trlist">${met.map((k) => card(`w${k}`, weaponName(k), WEAPON_AT, r.weapons[k])).join('')}</ul>`
  );
}

/** One class's roads, with a tab for each class there has been. */
function roads(save: LabSave, r: Room, cls: number): string {
  const now = classOf(save as Save);
  const tabs = Array.from(
    { length: now + 1 },
    (_, c) => `<button data-cls="${c}"${c === cls ? ' class="on" aria-pressed="true"' : ''}>${className(c)}</button>`,
  );
  const line = (div: number): string => {
    const got = r.medals[medalAt(cls, div)] ?? 0;
    return `<li><b>${classRoad(div, cls)}</b><span>${Array.from({ length: MEDALS }, (_, i) => medal(i + 1, i < got)).join('')}</span></li>`;
  };
  return (
    (now ? `<div class="trtabs">${tabs.join('')}</div>` : '') +
    `<ul class="trroads">${Array.from({ length: ROADS }, (_, d) => line(d)).join('')}</ul>` +
    `<ul class="trkey"><li>${medal(1, true)}${w('m1')}</li><li>${medal(2, true)}${w('m2')}</li><li>${medal(3, true)}${w('m3', { n: CLEAN })}</li></ul>`
  );
}

function feats(save: LabSave, r: Room): string {
  const { n, bookAll } = counts(save);
  const line = ({ id, steps }: (typeof FEATS)[number]): string => {
    const tier = r.feats[id];
    const more = tier < steps.length;
    const next = stepOf(steps, more ? tier : steps.length - 1, bookAll);
    return (
      `<li class="trcard"><div><b>${featText(id, next)}</b>${more ? trbar(n[id], next) : trbar(1, 1)}` +
      `<small>${more ? `${num(Math.min(n[id], next))} / ${num(next)}` : num(Math.max(n[id], next))}</small></div>` +
      `<b class="trlv${more ? '' : ' max'}">${num(tier)}</b></li>`
    );
  };
  return `<ul class="trlist">${FEATS.map(line).join('')}</ul>`;
}

/** What the rides are painted in here. */
const YELLOW = 0xf2c230;

/** The trophies as models, if this phone is up to it and nothing stops them; the drawn ones stay otherwise. They
 *  leave with the page. */
function models(save: LabSave, page: HTMLElement, at: HTMLElement): void {
  const forced = forcedTier(location.search);
  if (forced === null ? save.quality === 'low' : forced < 2) return;
  void load('lab.trophy.shelf', () => import('./trophyShelf'), { loud: false }).then((m) => {
    if (!m || !page.isConnected) return;
    const flat = [...at.childNodes];
    after(() =>
      whenFree(() => {
        const on = page.isConnected ? m.bare(at) : null;
        if (!on) return;
        after(() =>
          whenFree(() => {
            if (!page.isConnected) return on.context.getExtension('WEBGL_lose_context')?.loseContext();
            const stop = m.mount(at, standing(save).lv, forced !== null, () => at.replaceChildren(...flat), on);
            if (!stop) return;
            const gone = new MutationObserver(() => {
              if (page.isConnected) return;
              gone.disconnect();
              stop();
            });
            if (page.parentNode) gone.observe(page.parentNode, { childList: true });
          }),
        );
      }),
    );
  });
}

/** A step of the page, and the scene leaves the frame after it alone. */
const shown = (step: () => void) => (): void => {
  step();
  drawn();
};

export function open(host: Host): void {
  const { app, save } = host;
  const page = openPage(app, wordsOf<LobbyKey>('lobby')('trophy'), '');
  page.el.classList.add('trophypage');
  const body = page.el.querySelector<HTMLElement>('.pbody');
  if (!body) return;
  if (catchUp(save)) host.changed();
  const pay = money(price(save as Save, MASTER_CASH));
  const { lv } = standing(save);
  body.innerHTML = `${top(save)}<div class="trdue"></div><div class="trshelf"><div class="trstand">${flatShelf(lv)}</div></div>`;
  const at = (cls: string): HTMLElement => body.querySelector<HTMLElement>(cls) as HTMLElement;

  const due = (): void => {
    const { owe } = read(save);
    at('.trdue').innerHTML = owe ? owed(save, owe) : '';
    const b = at('.trdue').querySelector<HTMLButtonElement>('.trtake');
    if (!b) return;
    tap(b, () => {
      const paid = claim(save);
      if (paid) host.changed();
      soon(() => {
        at('.trdue').innerHTML = paid ? `<div class="trowe got"><b>${w('took', { n: money(paid) })}</b></div>` : '';
        drawn();
      });
    });
  };
  const cups = (cls: number): void => {
    patch(at('.trcups'), roads(save, read(save), cls));
  };
  // the page is long: what is under the shelf comes in the frame after it, and then a list a frame (X06)
  const under = (): void => {
    at('.trshelf').insertAdjacentHTML('beforeend', plaques(lv));
    body.insertAdjacentHTML(
      'beforeend',
      `<div class="trnote mid">${w('shelf')}</div>${head(tl('bkRide'))}<div class="trnote">${w('rideHow', { n: pay })}</div>` +
        `<div class="trrides"></div><div class="trarms"></div>${head(w('roads'))}<div class="trcups"></div>` +
        `${head(tl('bkAch'))}<div class="trfeats"></div><button class="x2 trbook">${w('book')}</button>`,
    );
    taps(at('.trcups'), { '[data-cls]': (b) => cups(Number(b.dataset.cls)) });
    at('.trbook').onclick = () =>
      void load('book', () => import('../bookPage')).then((m) => m?.openBook(app, save as Save, [], 'ride'));
  };
  const lists = (): (() => void)[] => {
    const r = read(save);
    return [
      () => patch(at('.trrides'), rides(save, r)),
      () => patch(at('.trarms'), weapons(r, colOf({ col: save.col }), pay)),
      () => patch(at('.trfeats'), feats(save, r)),
      () => fill(body, YELLOW),
    ];
  };
  due();
  // the four newer weapons are named in the rivals' words and modelled in their chunk
  const arms = Promise.all([gearLoad(), loadRivals()]);
  void inTurn(page.el, [() => {}, under, ...lists(), () => cups(classOf(save as Save))].map(shown))
    .then(() => models(save, page.el, at('.trstand')))
    .then(() => arms)
    .then(() => inTurn(page.el, lists().map(shown)));
}
