// G04: what a level gives, in words and small signs: for the results card's row, and for the archive's page, where
// it is either a parcel just taken or a level still ahead.

import '../../style.archive.css';
import { money, num, t } from '../../i18n';
import { coreWord, wordsOf } from '../../i18n/lab';
import type { ArchiveKey } from '../../i18n/lab/archive/en.archive';
import { tl } from '../../i18n/late';
import { type Loot, wantsCart } from '../../lab/archive/pay';
import { type Gift, TRIES } from '../../lab/archive/road';
import type { LabSave } from '../../lab/core/dept';
import { price } from '../../lab/core/price';
import type { BoxKind, CardId } from '../../lab/core/state';
import { WEAPON, type WeaponKind } from '../../sim/config';
import type { Look } from '../../wardrobe';
import { icon } from '../icons';
import { lookName, lookPlace } from '../lookArt';
import { rideName } from '../../rideText';
import { gearText } from '../talk';
import { deptIcon } from './deptIcons';

export const w = wordsOf<ArchiveKey>('archive');

/** One thing given: its sign and what it says. */
export interface Line {
  art: string;
  text: string;
}

/** A weapon's name; the later four have theirs in the rivals' words, which may still be on their way. */
function weapon(k: WeaponKind): string {
  if (k === 'pan') return tl('carryPan');
  if (k === 'bat') return tl('carryBat');
  if (k === 'oil') return tl('carryOil');
  return gearText()?.weapon[k][0] ?? '';
}

function cardName(id: CardId): string {
  const i = Number(id.slice(1));
  return id[0] === 'r' ? rideName(i) : weapon((Object.keys(WEAPON) as WeaponKind[])[i] ?? 'pan');
}

const cash = (n: number): Line => ({ art: '<i class="coin">$</i>', text: money(n) });
const data = (n: number): Line => ({ art: deptIcon('research'), text: `${coreWord('data')} ${num(n)}` });
const box = (k: BoxKind, n: number): Line => ({
  art: deptIcon('box'),
  text: `${w(k === 'safe' ? 'safe' : 'iron')}${n > 1 ? ` ×${n}` : ''}`,
});
const free = (k: WeaponKind, n: number): Line => ({ art: icon('burst'), text: w('free', { name: weapon(k), n }) });
const cart = (): Line => ({ art: icon('flag'), text: w('cart', { name: rideName(1) }) });
const mate = (n: number): Line => ({ art: deptIcon('crew'), text: w('mate', { name: t('mateName'), n }) });
const mark = (m: NonNullable<Gift['mark']>): Line =>
  m === 'slot'
    ? { art: deptIcon('sponsor'), text: w('slot') }
    : m === 'gear'
      ? { art: deptIcon('gear'), text: w('gear', { n: 10 }) }
      : { art: deptIcon('trophy'), text: w('title') };
/** `shown`: with a place for its picture (../thumbsLater.ts). The results card goes without, a thumbnail opens a second WebGL context. */
const look = (l: Look, shown: boolean): Line => ({
  art: (shown || l.k === 'paint' ? lookPlace(l) : '') || icon('star'),
  text: lookName(l.k, l.i),
});

const entries = <K extends string>(o: Partial<Record<K, number>>): [K, number][] => Object.entries(o) as [K, number][];

/** A parcel, the rarest things first. */
export const lootLines = (l: Loot, shown: boolean): Line[] => [
  ...l.marks.map(mark),
  ...l.looks.map((x) => look(x, shown)),
  ...(l.cart ? [cart()] : []),
  ...(l.mate ? [mate(l.mate)] : []),
  ...entries(l.free).map(([k, n]) => free(k, n)),
  ...entries(l.boxes).map(([k, n]) => box(k, n)),
  ...entries(l.cards).map(([id, n]) => ({ art: deptIcon('mods'), text: w('cardsOf', { name: cardName(id), n }) })),
  ...(l.data ? [data(l.data)] : []),
  ...(l.cash ? [cash(l.cash)] : []),
];

/** A level still ahead, or one behind: what the table says, at the player's prices. */
export function giftLines(g: Gift, save: LabSave): Line[] {
  const cards = (g.cards ?? 0) + (g.cart && !wantsCart(save) ? 2 : 0);
  return [
    ...(g.mark ? [mark(g.mark)] : []),
    ...(g.look ? [look(g.look, true)] : []),
    ...(g.cart && wantsCart(save) ? [cart()] : []),
    ...(g.mate ? [mate(g.mate)] : []),
    ...(g.free ? [free(g.free, TRIES)] : []),
    ...entries(g.boxes ?? {}).map(([k, n]) => box(k, n)),
    ...(cards ? [{ art: deptIcon('mods'), text: `${coreWord('cards')} ×${cards}` }] : []),
    ...(g.data ? [data(g.data)] : []),
    ...(g.cash ? [cash(price(save, g.cash))] : []),
  ];
}

export const lines = (all: Line[]): string => all.map((l) => `<li>${l.art}<span>${l.text}</span></li>`).join('');

/** The bar, `was` to `now` of it: a style and nothing else, so it never holds a tap up. */
export const bar = (was: number, now: number, go: boolean): string =>
  `<i class="lvbar${go ? ' go' : ''}" style="--was:${was.toFixed(3)};--now:${now.toFixed(3)}"><i></i></i>`;
