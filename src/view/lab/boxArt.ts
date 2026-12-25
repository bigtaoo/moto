// G05: how the things in a crate look -- a plate each, with a picture, how much, and what of. The rides and the
// weapons are the garage's own pictures; money and data are drawn here.

import { money, num } from '../../i18n';
import { coreWord, wordsOf } from '../../i18n/lab';
import type { BoxKey } from '../../i18n/lab/box/en.box';
import type { GearKey } from '../../i18n/lab/gear/en.gear';
import { type LateKey, tl } from '../../i18n/late';
import { WEAPONS } from '../../lab/box/bay';
import { rideCard } from '../../lab/box/draw';
import { type BoxKind, type CardId, coreOf } from '../../lab/core/state';
import type { Purse } from '../../lab/core/wallet';
import { nameOf } from '../../lab/crew/rules';
import { unpack } from '../../lab/gear/piece';
import { SETS, SLOTS } from '../../lab/gear/table';
import { MOST_STARS, STAR_CARDS, starsOf } from '../../lab/mods/stars';
import type { Save } from '../../meta';
import type { WeaponKind } from '../../sim/config';
import { rideName } from '../../rideText';
import { icon } from '../icons';
import { rivals } from '../rivalsLoad';
import { portrait } from './crewArt';
import { pieceTile } from './gearArt';
import { rideThumb, weaponThumb } from '../thumbs';
import { place } from '../thumbsLater';

const w = wordsOf<BoxKey>('box');

const NOTE = `<svg class="boxpic" aria-hidden="true" viewBox="0 0 56 40"><g fill="var(--green)" stroke="var(--ink)" stroke-width="2.5"><path d="M12 4l42 6-3 22L9 26z"/><path d="M3 10h44v24H3z"/></g><path d="M8 15h34v14H8z" fill="none" stroke="var(--paper)" stroke-width="2"/><circle cx="25" cy="22" r="5.5" fill="var(--paper)"/></svg>`;
const DATA = `<svg class="boxpic" aria-hidden="true" viewBox="0 0 56 40"><path d="M5 3h46v34H5z" fill="var(--ink)"/><path d="M10 8h36v24H10z" fill="var(--sky-far)"/><path d="M10 21h9l3-5 4 11 5-17 4 14 3-3h8" fill="none" stroke="var(--orange)" stroke-width="3" stroke-linejoin="round"/></svg>`;

const NAMED: Partial<Record<WeaponKind, LateKey>> = { pan: 'carryPan', bat: 'carryBat', oil: 'carryOil' };
/** The four newer weapons are named and modelled in the rivals' chunk (src/view/rivalsLoad.ts). */
type Newer = Exclude<WeaponKind, 'pan' | 'bat' | 'oil'>;

/** Whether `id` is drawn only once the rivals' chunk is in. */
export const wantsRivals = (id: CardId): boolean =>
  id[0] === 'w' && !NAMED[WEAPONS[Number(id.slice(1))]] && !rivals()?.gear;

/** The picture's name for ../thumbsLater.ts, or none: a crew mate is a drawing, and costs nothing. */
const artOf = (id: CardId): string => {
  const i = Number(id.slice(1));
  return id[0] === 'm' ? '' : id[0] === 'r' ? `r${i}` : `w${WEAPONS[i]}`;
};

/** A card's name, and its picture: a mate's own, or the place ../thumbsLater.ts fills (P12: the odds page). */
export function cardFace(id: CardId): { pic: string; name: string } {
  const { pic, name } = face(id, true);
  const art = artOf(id);
  return { pic: art ? place(art, 'pic') : pic, name };
}

function face(id: CardId, later: boolean): { pic: string; name: string } {
  const i = Number(id.slice(1));
  if (id[0] === 'r') return { pic: later ? '' : rideThumb(i, 0xf2c230) || icon('wrench'), name: rideName(i) };
  if (id[0] === 'm') return { pic: portrait(i, true), name: nameOf(i) };
  const kind = WEAPONS[i];
  const known = NAMED[kind];
  return {
    pic: later ? '' : (wantsRivals(id) ? '' : weaponThumb(kind)) || icon('bang'),
    name: known ? tl(known) : (rivals()?.talk.gearText()?.weapon[kind as Newer][0] ?? coreWord('cards')),
  };
}

/** Under a card: the star it goes towards, and how far that is. */
function star(save: Save, id: CardId): string {
  const s = starsOf(save, id);
  return s < MOST_STARS
    ? `<em>${icon('star')}${s + 1} · ${num(coreOf(save).cards[id] ?? 0)} / ${num(STAR_CARDS[s - 1])}</em>`
    : '';
}

function tag(save: Save, id: CardId): string {
  if (id === rideCard(save)) return `<i class="boxtag">${w('mine')}</i>`;
  return id[0] === 'r' && !save.garage.owned.includes(Number(id.slice(1))) ? `<i class="boxtag">${w('soon')}</i>` : '';
}

/** Gear, all alike: how many, how good, for where, and whose set it is. The words are the gear store's. */
function gearHtml(gear: readonly number[]): string {
  const g = wordsOf<GearKey>('gear');
  const p = unpack(gear[0]);
  if (!p) return '';
  const n = gear.length > 1 ? `<b>${num(gear.length)} ×</b>` : '';
  return `<span class="boxart">${pieceTile(p.slot, p)}</span><span class="boxsay">${n}<b>${g(SLOTS[p.slot])}</b><span>${g(`q${p.q}` as GearKey)}</span><em>${g(SETS[p.set])}</em></span>`;
}

/** What a purse holds, as the inside of a plate. `later`: a card's picture is only given its place, for `fill`
 *  (../thumbsLater.ts) to put it in. */
export function thingHtml(save: Save, p: Purse, later = false): string {
  const id = Object.keys(p.cards ?? {})[0] as CardId | undefined;
  if (p.gear?.length) return gearHtml(p.gear);
  const cash = p.cash ? `<b>${money(p.cash)}</b>` : '';
  const data = p.data ? `<b>+${num(p.data)}</b><span>${coreWord('data')}</span>` : '';
  if (id) {
    const { pic, name } = face(id, later);
    const art = later && artOf(id);
    return `<span class="boxart"${art ? ` data-art="${art}"` : ''}>${pic}</span><span class="boxsay"><b>+${num(p.cards?.[id] ?? 0)}</b><span>${name}</span>${star(save, id)}${cash}</span>${tag(save, id)}`;
  }
  return `<span class="boxart">${cash ? NOTE : ''}${data ? DATA : ''}</span><span class="boxsay">${cash}${data}</span>`;
}

/** The crate itself, drawn with CSS (src/style.box.css): it drops and its lid comes off, or stands shut. */
export const crate = (kind: BoxKind, how: 'opens' | 'open' | 'shut'): string =>
  `<i class="crate ${kind} ${how}" aria-hidden="true"><i></i></i>`;
