// G13: the crew's page: who rides and who works in support, the one looked at -- what he brings now and with the
// next star, or how far he is from signing -- and all eight as tiles. The rules are src/lab/crew/rules.ts; a
// contract on the table is read and signed on a sheet of its own (./crewSign.ts).

import { cue } from '../../cues';
import { event } from '../../funnel';
import { money, num } from '../../i18n';
import { coreWord, wordsOf } from '../../i18n/lab';
import type { LobbyKey } from '../../i18n/lab/lobby/en.lobby';
import { tl } from '../../i18n/late';
import type { Host } from '../../lab/core/dept';
import { coreOf } from '../../lab/core/state';
import { crewOf, memberOf, postOf, waits } from '../../lab/crew/record';
import { assign, basket, nameOf, raisable, raise, signable, starCost, starsAhead, starsAt } from '../../lab/crew/rules';
import { cardOf, CREW, CUP_CARDS, SETTLED } from '../../lab/crew/table';
import { MOST_STARS } from '../../lab/mods/stars';
import type { Save } from '../../meta';
import { buy, can, pitOf, price } from '../../pit';
import { BREAK_AT } from '../../feud';
import { icon } from '../icons';
import { inTurn, soon } from '../inTurn';
import { focusOn, keepFocus, patch, taps } from '../patch';
import { patchParts } from '../patchParts';
import { openPage } from '../subpage';
import { bulkHtml, bulkOf } from './bulk';
import { cardWord, portrait, starRow, supportLines, w, wingLines } from './crewArt';
import { loadLines, openContract } from './crewSign';
import { mark, toBench } from './look';
import { openShop, shopChip } from './shopChip';
import { short } from './short';
import { shy } from './shy';

const JOB = { wing: 'wing', sup0: 'sup', sup1: 'sup' } as const;

/** The three posts, and the hire that puts the wingman on the road. */
export function postsHtml(save: Save, at: number): string {
  const { wing, sup } = crewOf(save);
  const post = (id: number, job: 'wing' | 'sup'): string =>
    job === 'sup' && !id
      ? `<div class="crpost none"><small>${w('sup')}</small><b>${w('free')}</b></div>`
      : `<button class="crpost${id === at ? ' on' : ''}" data-id="${id}"><small>${w(job)}</small>${portrait(id, true)}<b>${shy(nameOf(id))}</b></button>`;
  const booked = pitOf(save).mate === true;
  const hire = booked
    ? `<div class="crhired">${icon('user')} ${tl('booked')}</div>`
    : `<div class="labpair"><button class="x2 crhire"${can(save, 'mate') ? '' : ' disabled'}><span>${w('hire')}</span> <b>${money(price(save, 'mate'))}</b>${short(save, price(save, 'mate'))}</button>${shopChip(save.cash < price(save, 'mate'))}</div>`;
  return `<div class="crposts">${post(wing, 'wing')}${sup.map((id) => post(id, 'sup')).join('')}</div>${hire}`;
}

/** Numbers now, and after the next star. */
function lines(now: [string, string][], next: [string, string][] | null): string {
  return now
    .map(([name, v], i) => `<li><span>${name}</span><b>${v}${next ? ` <i>→</i> <u>${next[i][1]}</u>` : ''}</b></li>`)
    .join('');
}

/** How far a rival is from putting a contract on the table. */
function feudHtml(save: Save, id: number): string {
  const n = Math.min(SETTLED, crewOf(save).feuds[id]);
  const boxes = Array.from(
    { length: SETTLED },
    (_, i) => `<i class="${i < n ? 'on' : ''}">${i < n ? icon('burst') : ''}</i>`,
  );
  return (
    `<div class="crfeud"><b>${w('settled', { n: num(n), m: num(SETTLED) })}</b><span aria-hidden="true">${boxes.join('')}</span></div>` +
    `<div class="crnote">${w('how', { n: num(BREAK_AT) })}</div>`
  );
}

/** Why the next star cannot be had, or null. */
export function lacking(save: Save, id: number): string | null {
  const n = starsAt(save, id);
  if (n >= MOST_STARS) return coreWord('full');
  const cost = starCost(save, id, n + 1);
  const need = cost.cards?.[cardOf(id)] ?? 0;
  const have = coreOf(save).cards[cardOf(id)] ?? 0;
  if (have < need) return w('lack', { n: need - have });
  return save.cash < (cost.cash ?? 0) ? w('noCash') : null;
}

function memberHtml(save: Save, id: number): string {
  const n = starsAt(save, id);
  const more = n < MOST_STARS;
  const post = postOf(save, id);
  const why = lacking(save, id);
  const cost = more ? starCost(save, id, n + 1) : null;
  const [have, need] = [coreOf(save).cards[cardOf(id)] ?? 0, cost?.cards?.[cardOf(id)] ?? 0];
  const sup = id
    ? `<div class="crjob"><h3>${w('sup')}</h3><ul>${lines(supportLines(save, id, n), more ? supportLines(save, id, n + 1) : null)}</ul>` +
      (id === 4 ? `<div class="crnote pan">${w(basket(save) === 'taken' ? 'panNote' : 'pan')}</div>` : '') +
      `${post === 'sup0' || post === 'sup1' ? '' : `<div class="crnote">${w('inSup')}</div>`}</div>`
    : '';
  const wing = `<div class="crjob"><h3>${w('wing')}</h3><ul>${lines(wingLines(id, n), more ? wingLines(id, n + 1) : null)}</ul><div class="crnote">${w('vs')}</div></div>`;
  const moves = [
    post === 'wing' ? '' : `<button class="x2" data-post="wing">${w('toWing')}</button>`,
    !id || post === 'sup0' || post === 'sup1' ? '' : `<button class="x2" data-post="sup">${w('toSup')}</button>`,
    !id || !post ? '' : `<button class="x2" data-post="off">${w('rest')}</button>`,
  ].join('');
  // both seats at the side taken: who gives one up for him
  const { sup: seats } = crewOf(save);
  const out = id && post !== 'sup0' && post !== 'sup1' && seats[0] && seats[1] ? seats[0] : 0;
  return (
    `<div class="crjobs">${sup}${wing}</div>` +
    (cost
      ? `<div class="crcards"><span>${cardWord()} <b>${num(have)} / ${num(need)}</b></span><span class="crcost${save.cash < (cost.cash ?? 0) ? ' no' : ''}">${money(cost.cash ?? 0)}</span><i style="--p:${Math.min(1, have / need)}"></i></div>`
      : '') +
    `<button class="primary crgo"${why ? ` disabled>${why}` : `>${icon('star')} ${w('raise', { n: n + 1 })}`}</button>` +
    bulkHtml((most) => starsAhead(save, id, most)) +
    (moves ? `<div class="crmoves">${moves}</div>` : '') +
    (out ? `<div class="crnote">${w('makeRoom', { name: nameOf(out) })}</div>` : '') +
    (id ? `<div class="crnote">${w('twin', { name: nameOf(id) })}</div>` : '')
  );
}

/** The one looked at. */
export function benchHtml(save: Save, id: number, fresh = 0): string {
  const ours = memberOf(save, id);
  const post = postOf(save, id);
  const said = w(`p${id}` as 'p0');
  const sub = ours
    ? `${starRow(starsAt(save, id), MOST_STARS, fresh)}<q>${said}</q>${post && (id || ours) ? `<em>${w(JOB[post])}</em>` : ''}`
    : waits(save, id)
      ? `<em class="wait">${w('waiting')}</em>`
      : '';
  const what = ours
    ? memberHtml(save, id)
    : waits(save, id)
      ? `<button class="primary crread">${w('read')}</button>`
      : id
        ? feudHtml(save, id)
        : `<div class="crnote">${tl('mateTip')}</div>`;
  // what he would bring, before he is signed
  const brings =
    ours || !id
      ? ''
      : `<div class="crjobs"><div class="crjob"><h3>${w('sup')}</h3><ul>${lines(supportLines(save, id, 1), null)}</ul>${id === 4 ? `<div class="crnote pan">${w('pan')}</div>` : ''}</div></div>`;
  return `<div class="crhead">${portrait(id, ours)}<div><b>${nameOf(id)}</b>${sub}</div></div>${brings}${what}`;
}

export function tilesHtml(save: Save, at: number): string {
  const c = crewOf(save);
  const tile = (id: number): string => {
    const ours = memberOf(save, id);
    const has = signable(save, id) || raisable(save, id);
    const under = ours
      ? `${num(starsAt(save, id))}${icon('star')}`
      : id
        ? `${num(Math.min(SETTLED, c.feuds[id]))} / ${num(SETTLED)}`
        : icon('lock');
    return `<button class="crtile${id === at ? ' on' : ''}${has ? ' has' : ''}${ours ? '' : ' no'}${waits(save, id) ? ' wait' : ''}" data-id="${id}" aria-pressed="${id === at}">${portrait(id, ours)}<b>${shy(nameOf(id))}</b><small>${under}</small></button>`;
  };
  return (
    `<div class="cuphead">${w('members')}</div><div class="crtiles">${CREW.map(tile).join('')}</div>` +
    `<div class="crnote">${w('cardsHow', { n: num(CUP_CARDS) })}</div>`
  );
}

/** Who the page opens on: a contract to sign, a star to be had, or whoever rides. */
export function firstOf(save: Save): number {
  return (
    CREW.find((id) => signable(save, id)) ??
    CREW.find((id) => waits(save, id)) ??
    CREW.find((id) => raisable(save, id)) ??
    crewOf(save).wing
  );
}

export function open(host: Host): void {
  const save = host.save as Save;
  let at = firstOf(save);
  const { el } = openPage(
    host.app,
    wordsOf<LobbyKey>('lobby')('crew'),
    '<div class="crtop"></div><div class="crbench"></div><div class="crshelf"></div>',
  );
  el.classList.add('crewpage');
  const body = el.querySelector('.pbody') as HTMLElement;
  const [top, bench, shelf] = [...body.children] as HTMLElement[];
  void loadLines();

  const posts = (): void => patch(top, postsHtml(save, at));
  // a part to a frame, and what was pressed first (X06)
  const look = (first: string, fresh = 0): void =>
    void patchParts(bench, benchHtml(save, at, fresh), { lists: '.crjobs', first });
  // another may be looked at before the last of them is there
  const tiles = (): void =>
    void patchParts(shelf, tilesHtml(save, at), { lists: '.crtiles', few: 2 }).then(() => mark(shelf, String(at)));
  taps(body, {
    '.crpost[data-id], .crtile': (b) => {
      at = Number(b.dataset.id);
      look('.crhead');
      mark(top, String(at));
      mark(shelf, String(at));
      focusOn(shelf, `.crtile[data-id="${at}"]`);
      toBench(bench);
    },
    '.crhire': () => {
      const had = save.cash;
      if (!buy(save, 'mate')) return;
      event('pit_bought', { kind: 'mate', price: had - save.cash, cash: save.cash, show: save.show });
      done(true);
    },
    '.labshop': () => openShop(host, () => void inTurn(body, [() => look(''), posts, tiles])),
    '.crgo': () => {
      if (raise(save, at)) done(false, starsAt(save, at));
    },
    '.labbulk button': (b) => {
      const n = bulkOf(b);
      if (n && raise(save, at, n)) done(false, starsAt(save, at), '.labbulk button');
    },
    '[data-post]': (b) => {
      const { sup } = crewOf(save);
      const to = b.dataset.post;
      // a full support gives up the one who has been there the longest
      assign(save, at, to === 'wing' ? 'wing' : to === 'off' ? null : sup[0] && !sup[1] ? 'sup1' : 'sup0');
      done(false);
    },
    '.crread': () =>
      openContract(host, at, () => {
        done(true);
        toBench(bench); // for when the sheet is put away
      }),
  });
  /** Something changed: `paid` for the coin's sound, where a star has a sound of its own. */
  const done = (paid: boolean, fresh = 0, back = '.primary'): void => {
    if (paid) cue('coin');
    host.changed();
    soon(() => {
      void inTurn(body, [() => look('.primary', fresh), posts, tiles]);
      keepFocus(body, back, `.crtile[data-id="${at}"]`);
    });
  };
  soon(() => void inTurn(body, [posts, () => look('.crhead'), tiles]));
}
