// S14: the collection book, off the achievements tile on the title card, in its own chunk. One tab per
// page (src/book.ts): the achievements, then the rivals, rides, weapons, hazards and themes met on the
// road, then every hat, paint and back item. What hasn't been found is a black silhouette with "???"; a
// finished page has a reward to take.
//
// Scrolling on a phone: the grid is plain HTML whose pictures are data URLs drawn once and cached (the
// garage's src/view/thumbs.ts), each card is `content-visibility: auto` (style.collect.css), and nothing
// listens to the scroll. The pictures of a tab are drawn on the frame after it opens, so the tab shows
// at once and the pictures follow.

import { openPage } from './subpage';
import { icon } from './icons';
import { lookArt, lookName } from './lookArt';
import { rideThumb, weaponThumb } from './thumbs';
import { rideName } from './garage';
import { colOf, type Col } from '../col';
import { PAGES, PAGE_PRIZE, entries, pageDone, claimPage, bookCount, type Page, type Entry } from '../book';
import { TRACKS, target } from '../ach2';
import { ACHIEVEMENTS, type Unlocked } from '../rewards';
import { ROSTER, type WeaponKind } from '../sim/config';
import { rarity, source, type Look } from '../wardrobe';
import { riderLabel } from '../names';
import { storeSave, type Save } from '../meta';
import { t, money, type Key } from '../i18n';
import { tl, loadLate, type LateKey } from '../i18n/late';
import { loadRivals, rivals } from './rivalsLoad';
import type { Gear } from '../i18n/talk.en';
import * as funnel from '../funnel';
import '../style.collect.css';

const CARRY: Record<string, LateKey> = { pan: 'carryPan', bat: 'carryBat', oil: 'carryOil' };
/** S12's four are named in the rivals' lazy text (src/view/talk.ts); null if it could not be fetched. */
let gear: Gear | null = null;
const weaponName = (id: string): string =>
  CARRY[id] ? tl(CARRY[id]) : (gear?.weapon[id as Exclude<WeaponKind, 'pan' | 'bat' | 'oil'>]?.[0] ?? '???');
const big = (i: Parameters<typeof icon>[0]): string => `<span class="ic-big">${icon(i)}</span>`;

/** A card: its picture (drawn after the tab opens, from `art`), its name, and a line under it. */
const card = (e: Entry, art: string, name: string, under = ''): string =>
  `<div class="bk${e.got ? '' : ' no'}" data-art="${art}"><span class="pic"></span><b>${e.got ? name : '???'}</b>${under}</div>`;

const rareTag = (l: Look): string => {
  const r = rarity(l.k, l.i);
  return `<i class="rare r${r}">${tl(`rare${r}` as LateKey)}</i>`;
};

/** A card's picture, by its `data-art`. */
function art(key: string): string {
  const [k, id] = key.split(':');
  switch (k) {
    case 'r': {
      const spec = ROSTER.find((r) => r.name === id);
      return spec ? rideThumb(0, spec.ride) : big('skull');
    }
    case 'ride':
      return rideThumb(Number(id), 0xf2c230);
    case 'w':
      // S12's four are modelled in the rivals' chunk: without it a bat would stand in (and be cached)
      return CARRY[id] || rivals()?.gear ? weaponThumb(id as WeaponKind) : big('bang');
    case 'h':
      return big('warn');
    case 't':
      return big('flag');
    case 'paint':
    case 'hat':
    case 'back':
      return lookArt({ k, i: Number(id) }) || big('star');
  }
  return '';
}

function grid(save: Save, c: Col, p: Page, fresh: Unlocked[]): string {
  const es = entries(save, c, p);
  if (p === 'ach') return achList(save, c, fresh);
  const cards = es.map((e) => {
    switch (p) {
      case 'r':
        return card(
          e,
          `r:${e.id}`,
          e.id === 'boss' ? t('bossTag') : e.id === 'thug' ? t('thugName') : riderLabel(e.id),
        );
      case 'ride':
        return card(e, `ride:${e.id}`, rideName(Number(e.id)));
      case 'w':
        return card(e, `w:${e.id}`, weaponName(e.id));
      case 'h':
        return card(e, `h:${e.id}`, tl(`hz_${e.id}` as LateKey));
      case 't':
        return card(e, `t:${e.id}`, t(`mut_${e.id}` as Key));
      default: {
        const l: Look = { k: p as Look['k'], i: Number(e.id) };
        // a look not owned says where it comes from: the shop, the weeks, the book, an achievement
        const where = e.got ? rareTag(l) : `<small>${tl(`src_${source(l.k, l.i)}` as LateKey)}</small>`;
        return card(e, `${p}:${e.id}`, lookName(l.k, l.i), where);
      }
    }
  });
  return `<div class="grid">${cards.join('')}</div>`;
}

/** The achievements: the first 17 (main tables), then the tiered ones (late table), won ones ticked. */
function achList(save: Save, c: Col, fresh: Unlocked[]): string {
  const old = ACHIEVEMENTS.map((a) => {
    const got = save.ach.includes(a.id);
    const cls = fresh.some((f) => f.id === a.id) ? 'got new' : got ? 'got' : '';
    return `<div class="ac ${cls}"><span><b>${t(`a_${a.id}` as Key)}</b><small>${t(`ad_${a.id}` as Key)}</small></span><i>${got ? icon('star') : '+' + money(a.pay)}</i></div>`;
  });
  const all = bookCount(save, c).all;
  const tiers = TRACKS.flatMap((tr) =>
    tr.steps.map((_, i) => {
      const id = `${tr.id}${i + 1}`;
      const got = c.ach.includes(id);
      const n = target(tr, i, all);
      return `<div class="ac${got ? ' got' : ''}"><span><b>${tl(`a2_${id}` as LateKey)}</b><small>${tl(`ad2_${tr.id}` as LateKey, { n })}</small></span><i>${got ? icon('star') : `+${money(tr.pay[i])} ${tl('showCash')}`}</i></div>`;
    }),
  );
  return [...old, ...tiers].join('');
}

/** The strip over a page: how much is found, and its reward (to take, taken, or to work for). */
function claimStrip(save: Save, c: Col, p: Page): string {
  const es = entries(save, c, p);
  const n = es.filter((e) => e.got).length;
  const prize = PAGE_PRIZE[p];
  const what =
    typeof prize === 'number'
      ? `+${money(prize)} ${tl('showCash')}`
      : `${lookName(prize.k, prize.i)} ${rareTag(prize)}`;
  if (c.book.includes(p)) return `<div class="claim done">${icon('star')} ${n}/${es.length} · ${what}</div>`;
  const ready = pageDone(save, c, p);
  return `<div class="claim"><span>${n}/${es.length} · ${tl('bkPrize')} ${what}</span><button class="take" ${ready ? '' : 'disabled'}>${tl('bkTake')}</button></div>`;
}

const TAB: Record<Page, LateKey> = {
  ach: 'bkAch',
  r: 'bkR',
  ride: 'bkRide',
  w: 'bkW',
  h: 'bkH',
  t: 'bkT',
  hat: 'bkHat',
  paint: 'bkPaint',
  back: 'bkBack',
};

/** Open the book over `app` (on the achievements, or `at`); `fresh`: achievements just won, marked new. */
export function openBook(app: HTMLElement, save: Save, fresh: Unlocked[] = [], at: Page = 'ach'): void {
  const named = loadRivals().then(async () => {
    gear = (await rivals()?.talk.gearLoad()) ?? null;
  });
  void Promise.all([loadLate(), named]).then(() => {
    const c = colOf(save);
    const { n, all } = bookCount(save, c);
    const page = openPage(
      app,
      tl('bkHead', { n, m: all }),
      '<div class="book"><div class="tabs"></div><div class="pg"></div></div>',
    );
    const body = page.el.querySelector<HTMLElement>('.pbody')!;
    body.classList.add('bookbody');
    const tabs = page.el.querySelector<HTMLElement>('.tabs')!;
    const pg = page.el.querySelector<HTMLElement>('.pg')!;
    let frame = 0;
    const show = (p: Page): void => {
      tabs.innerHTML = PAGES.map(
        (x) =>
          `<button data-p="${x}" class="${x === p ? 'on' : ''}${c.book.includes(x) ? ' full' : ''}">${tl(TAB[x])}</button>`,
      ).join('');
      tabs.querySelectorAll<HTMLButtonElement>('button').forEach((b) => {
        b.onclick = () => show(b.dataset.p as Page);
      });
      tabs.querySelector('.on')?.scrollIntoView({ block: 'nearest', inline: 'nearest' });
      pg.innerHTML = claimStrip(save, c, p) + grid(save, c, p, fresh);
      body.scrollTop = 0;
      const take = pg.querySelector<HTMLButtonElement>('.take');
      if (take)
        take.onclick = () => {
          if (!claimPage(save, c, p)) return;
          storeSave(save);
          funnel.event('book_page', { page: p });
          show(p);
        };
      // the pictures on the next frame: the tab is up first
      cancelAnimationFrame(frame);
      frame = requestAnimationFrame(() => {
        pg.querySelectorAll<HTMLElement>('.bk').forEach((el) => {
          const pic = el.querySelector('.pic');
          if (pic) pic.outerHTML = art(el.dataset.art ?? '');
        });
      });
    };
    show(at);
    page.el.querySelector<HTMLButtonElement>('.back')?.focus({ preventScroll: true });
  });
}
