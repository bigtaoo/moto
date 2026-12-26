// G06: the mod bay's page. One thing on the bench -- its stars, every number now and with the next star, what its
// third and fifth stars do, what the next one costs -- and everything that takes stars as tiles beside it. The
// numbers are src/lab/mods/facts.ts's, the same the race is given; the buying is `raise`. A tile wears a dot
// when it can be raised now, and only then, as the lobby's plate does.

import '../../style.mods.css';
import { gameNow } from '../../clock';
import { getLang, money, num, t } from '../../i18n';
import { className, coreWord, wordsOf } from '../../i18n/lab';
import { loadLate, tl } from '../../i18n/late';
import type { ModsKey } from '../../i18n/lab/mods/en.mods';
import type { Host } from '../../lab/core/dept';
import { powers } from '../../lab/core/power';
import { classOf } from '../../lab/core/price';
import { lab } from '../../lab/core/run';
import type { CardId } from '../../lab/core/state';
import { type Extra, type Facts, factsOf, firstOf, type Line, type LineKey, type Trait } from '../../lab/mods/facts';
import { plate, plateAdd, platesAhead, raise, starOf, starsAhead } from '../../lab/mods/rules';
import { MOST_STARS } from '../../lab/mods/stars';
import { isRide, ITEMS, numberOf, PLATE, WEAPONS } from '../../lab/mods/table';
import { armsShown, rideShown } from '../../garageRules';
import type { Save } from '../../meta';
import { PAINTS } from '../../shop';
import { LAB_TOP } from '../../sim/classes';
import { NEW_KINDS } from '../../sim/config';
import { knackText, rideName } from '../../rideText';
import { icon } from '../icons';
import { one } from './figures';
import { mark, toBench } from './look';
import { shy } from './shy';
import { loadRivals, rivals } from '../rivalsLoad';
import { soon } from '../inTurn';
import { focusOn, taps } from '../patch';
import { patchParts } from '../patchParts';
import { openPage } from '../subpage';
import { bulkHtml, bulkOf } from './bulk';
import { fill, place } from '../thumbsLater';

const w = wordsOf<ModsKey>('mods');
type Gear = NonNullable<ReturnType<NonNullable<ReturnType<typeof rivals>>['talk']['gearText']>>;

const CARRY = { pan: 'carryPan', bat: 'carryBat', oil: 'carryOil' } as const;

/** What a thing is called; the four newest weapons once their table is in. */
function nameOf(id: CardId, gear: Gear | null): string {
  if (isRide(id)) return rideName(numberOf(id));
  const { kind } = WEAPONS[numberOf(id)];
  if (kind === 'pan' || kind === 'bat' || kind === 'oil') return tl(CARRY[kind]);
  return gear?.weapon[kind][0] ?? '';
}

const picture = (id: CardId): string => place(isRide(id) ? `r${numberOf(id)}` : `w${WEAPONS[numberOf(id)].kind}`);

/** A line's number as the player reads it: permille as percent, thousandths of a m/s as km/h. */
export const shown = (key: LineKey, n: number): string =>
  key === 'top' ? `+${one(n * 0.0036)} ${t('kmh')}` : `+${one(n / 10)}%`;

const LABEL: Record<LineKey, () => string> = {
  packed: () => w('attack'),
  defence: () => w('defence'),
  top: () => t('upTop'),
  steer: () => t('upSteer'),
  accel: () => w('accel'),
};

const line = ({ key, now, after }: Line): string =>
  `<li><span>${LABEL[key]()}</span><b>${shown(key, now)}${after === null ? '' : ` <i>→</i> <u>${shown(key, after)}</u>`}</b></li>`;

/** The six stars; `fresh` is the one just fitted. */
const stars = (n: number, fresh = 0): string =>
  `<span class="mdstars" role="img" aria-label="${n}/${MOST_STARS}">${Array.from(
    { length: MOST_STARS },
    (_, i) => `<i class="${i < n ? 'on' : ''}${i + 1 === fresh ? ' fresh' : ''}">${icon('star')}</i>`,
  ).join('')}</span>`;

function trait(x: Trait, gear: Gear | null): string {
  const [name, does] = knackText(x.perk, gear?.perk) ?? ['', ''];
  const what = x.more ? w(`more_${x.perk}`, { n: one(x.more / 10) }) : does;
  return `<li class="${x.has ? 'on' : ''}"><em>${x.star}${icon('star')}</em><span><b>${name}</b> ${what}</span></li>`;
}

const extra = (x: Extra): string =>
  `<li class="${x.has ? 'on' : ''}"><em>${x.star}${icon('star')}</em><span>${w(`fx_${x.fx}`, { n: one(x.n) })}</span></li>`;

/** What a licence class's weapon does by itself (G17), under its numbers. */
const own = (id: CardId): string => {
  const kind = isRide(id) ? '' : WEAPONS[numberOf(id)].kind;
  const does = NEW_KINDS.find((k) => k === kind);
  return does ? `<p class="mdnote">${w(`does_${does}`)}</p>` : '';
};

/** Whether what comes next for it is a plate (G22), not a star. */
const plating = (f: Facts): boolean => f.stars >= MOST_STARS && f.need > 0;

/** Why the next star or plate cannot be had, or null. */
export function lacking(f: Facts, cash: number): string | null {
  if (!f.need) return coreWord('full');
  if (!f.owned) return isRide(f.id) ? w('garageFirst') : w('classFirst', { c: className(WEAPONS[numberOf(f.id)].cls) });
  if (f.have < f.need) return w('lack', { n: f.need - f.have });
  return cash < f.cash ? w('noCash') : null;
}

/** The line under the numbers: power when the next race takes the thing, else when its stars count. */
function counts(save: Save, f: Facts): string {
  if (!f.used) return `<p class="mdnote">${w(isRide(f.id) ? 'whenRidden' : 'whenPacked')}</p>`;
  const now = gameNow();
  const add = plating(f) ? plateAdd(f.id) : f.need ? starOf(f.id, f.stars + 1) : {};
  const [was, will] = powers(lab, save, now, add);
  const cls = classOf(save);
  const capped = isRide(f.id) && lab.sum(save, now).top + (add.top ?? 0) > LAB_TOP[cls];
  return (
    `<p class="mdpower"><span>${coreWord('power')}</span><b>${num(was)}${will > was ? ` <i>→</i> <u>${num(will)}</u>` : ''}</b></p>` +
    (capped ? `<p class="mdnote">${w('topFull', { c: className(cls) })}</p>` : '')
  );
}

/** The thing on the bench; `fresh` is the star just fitted, or the plate. */
export function benchHtml(save: Save, f: Facts, gear: Gear | null, fresh = 0): string {
  const why = lacking(f, save.cash);
  const tag = f.used ? (isRide(f.id) ? t('riding') : tl('packed')) : '';
  const cards = f.need
    ? `<div class="mdcards"><span>${coreWord('cards')} <b>${num(f.have)} / ${num(f.need)}</b></span><span class="mdcash${save.cash < f.cash ? ' no' : ''}">${money(f.cash)}</span><i style="--p:${Math.min(1, f.have / f.need)}"></i></div>`
    : '';
  const go = why
    ? `<button class="primary mdgo" disabled>${why}</button>`
    : `<button class="primary mdgo">${plating(f) ? w('plate', { n: f.plates + 1 }) : `${icon('star')} ${w('raise', { n: f.stars + 1 })}`}</button>`;
  const lit = f.plates ? 0 : fresh;
  const plates = f.plates ? `<em class="mdplates${fresh ? ' fresh' : ''}">${w('plates', { n: f.plates })}</em>` : '';
  const is = plating(f) ? `<p class="mdnote">${w('plateIs', { n: one(PLATE.adds / 10) })}</p>` : '';
  return `<div class="mdhead">${picture(f.id)}<div><b>${nameOf(f.id, gear)}</b>${stars(f.stars, lit)}${plates}${tag ? `<em>${tag}</em>` : ''}</div></div>
    <div class="mdwhat"><ul class="mdnums${fresh ? ' fresh' : ''}">${f.lines.map(line).join('')}</ul>${is}${own(f.id)}${counts(save, f)}
    <ul class="mdtraits">${f.traits.map((x) => trait(x, gear)).join('')}${f.extras.map(extra).join('')}</ul></div>${cards}${go}${bulkHtml((n) => (plating(f) ? platesAhead : starsAhead)(save, f.id, n))}`;
}

function tile(f: Facts, gear: Gear | null, on: boolean): string {
  const cls = `mdtile${on ? ' on' : ''}${f.can ? ' has' : ''}${f.owned ? '' : ' no'}`;
  // past the stars it is always forty cards: the tile has no room for that and the plates too
  const cards = f.plates ? num(f.have) : f.need ? `${num(f.have)}/${num(f.need)}` : t('max');
  const has = f.plates ? `${icon('star')}+${num(f.plates)}` : `${f.stars}${icon('star')}`;
  return `<button class="${cls}" data-id="${f.id}" aria-pressed="${on}">${picture(f.id)}<b>${shy(nameOf(f.id, gear))}</b><small><span>${f.owned ? '' : icon('lock')}${has}</span><span>${cards}</span></small></button>`;
}

/** The tiles, the thing `at` marked. */
export function shelfHtml(save: Save, at: CardId, gear: Gear | null): string {
  const group = (name: string, ids: readonly CardId[]): string =>
    `<div class="cuphead">${name}</div><div class="mdtiles">${ids.map((id) => tile(factsOf(save, id), gear, id === at)).join('')}</div>`;
  return (
    group(
      t('rides'),
      ITEMS.filter((id) => isRide(id) && rideShown(save, numberOf(id))),
    ) +
    group(
      w('weapons'),
      ITEMS.filter((id) => !isRide(id) && numberOf(id) < armsShown(save)),
    )
  );
}

export function open(host: Host): void {
  const save = host.save as Save;
  let at = firstOf(save, ITEMS);
  let gear = rivals()?.talk.gearText() ?? null;
  const { el } = openPage(
    host.app,
    wordsOf<'mods'>('lobby')('mods'),
    '<div class="mdbench"></div><div class="mdshelf"></div>',
  );
  el.classList.add('modspage');
  const body = el.querySelector('.pbody') as HTMLElement;
  const [bench, shelf] = [...body.children] as HTMLElement[];

  const tiles = (): void =>
    void patchParts(shelf, shelfHtml(save, at, gear), {
      lists: '.mdtiles',
      few: 4,
      first: `[data-id="${at}"]`,
    }).then(() => {
      mark(shelf, at); // another may be looked at by now
      fill(body, PAINTS[save.paint.cur].ride);
    });
  // a part to a frame, and what was pressed first; the shelf when the bench is there, and not along with it (X06)
  let due = false;
  const look = (first: string, fresh = 0): void =>
    void patchParts(bench, benchHtml(save, factsOf(save, at), gear, fresh), { lists: '.mdwhat', first }).then(() => {
      if (due) tiles();
      due = false;
    });
  const draw = (fresh = 0): void => {
    due = true;
    look('.mdgo', fresh);
  };
  const did = (back: string): void => {
    host.changed();
    const f = factsOf(save, at);
    soon(() => {
      draw(f.plates || f.stars);
      focusOn(body, back, `.mdtile[data-id="${at}"]`);
    });
  };
  taps(body, {
    '.mdgo': () => {
      if (raise(save, at) || plate(save, at)) did('.mdgo');
    },
    '.labbulk button': (b) => {
      const n = bulkOf(b);
      // the last star of all can bring plates: not a thing to put the focus on, no more than the next price is
      if (n && (raise(save, at, n) || plate(save, at, n))) did('.labbulk button');
    },
    '.mdtile': (b) => {
      at = b.dataset.id as CardId;
      look('.mdhead');
      mark(shelf, at);
      fill(body, PAINTS[save.paint.cur].ride);
      focusOn(shelf, `[data-id="${at}"]`);
      toBench(bench);
    },
  });
  soon(draw);
  if (gear) return;
  // the newest weapons' names and the knacks are the rivals' words (src/view/talk.ts), a chunk of their own
  // and the licence classes' rides are late words (G17)
  void Promise.all([loadRivals(), loadLate(getLang())])
    .then(() => rivals()?.talk.gearLoad())
    .then((g) => {
      if (!g || !el.isConnected) return;
      gear = g;
      draw();
    });
}
