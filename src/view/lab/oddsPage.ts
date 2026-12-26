// P12: what the crates have in them and how likely each of it is, for this player and now. Every number is asked of
// src/lab/box/odds.ts, which works them out of the rules the crates are filled by; none is in the words. It lies over
// the crates' page (./boxPage.ts) and leaves the crate on the bench as it is.

import '../../style.odds.css';
import { gameNow } from '../../clock';
import { getLang, money, num } from '../../i18n';
import { coreWord, wordsOf } from '../../i18n/lab';
import type { BoxKey } from '../../i18n/lab/box/en.box';
import type { GearKey } from '../../i18n/lab/gear/en.gear';
import { bayOf } from '../../lab/box/bay';
import { envOf, rideCard } from '../../lab/box/draw';
import { oddsOf, owedIn, whoseOdds } from '../../lab/box/odds';
import { BOX_KINDS } from '../../lab/core/state';
import { SETS, SLOTS } from '../../lab/gear/table';
import type { Save } from '../../meta';
import { soon } from '../inTurn';
import { patchParts } from '../patchParts';
import { loadRivals } from '../rivalsLoad';
import { scrollHint } from '../scrollHint';
import { openPage } from '../subpage';
import { fill } from '../thumbsLater';
import { cardFace, crate, wantsRivals } from './boxArt';

const w = wordsOf<BoxKey>('box');
const g = wordsOf<GearKey>('gear');

/** A chance as the language writes it, to a tenth of a percent: 12.5% · 12,5 % · %12,5. */
export const chance = (p: number): string =>
  new Intl.NumberFormat(getLang(), { style: 'percent', maximumFractionDigits: 1 }).format(p);

const row = (what: string, p: number): string => `<li><span>${what}</span><b>${chance(p)}</b></li>`;

export function oddsHtml(save: Save, now: number): string {
  const env = envOf(save, now);
  const b = bayOf(save);
  const kinds = BOX_KINDS.map((kind) => {
    const o = oddsOf(save, b, kind, env);
    const of = (n: number, what: string): string => `${num(n)} × ${what}`;
    const rows = [
      o.cards ? row(of(o.cards.n, coreWord('cards')), o.cards.p) : '',
      o.gear ? row(of(o.gear.n, coreWord('gear')), o.gear.p) : '',
      row(money(o.cash.n), o.cash.p),
      row(of(o.data.n, coreWord('data')), o.data.p),
      o.mix ? row(`${money(o.mix.cash)} + ${of(o.mix.data, coreWord('data'))}`, 1) : '',
    ];
    return `<section class="oddskind">${crate(kind, 'shut')}<h3>${w(kind)}</h3><ul>${rows.join('')}</ul></section>`;
  });
  return `<p class="oddssay">${w('what')} ${w('oddsNow')}</p><div class="oddskinds">${kinds.join('')}</div>${whose(save, now)}${gear(save, now)}`;
}

/** Whose the cards are: the same for every kind, unless the ride in use is owed those of the next cardboard one. */
function whose(save: Save, now: number): string {
  const env = envOf(save, now);
  if (!env.cards) return '';
  const b = bayOf(save);
  const n = owedIn(save, b, env);
  const name = cardFace(rideCard(save)).name;
  const owed =
    n === null ? '' : `<p class="oddssay owed">${n > 1 ? w('pity', { n, name }) : w('pitySure', { name })}</p>`;
  const who = whoseOdds(save, b, 'iron', env).map(({ id, p }) => {
    const { pic, name } = cardFace(id);
    return `<li><i class="oddspic">${pic}</i><span>${name}</span><b>${chance(p)}</b></li>`;
  });
  return `<h3 class="cuphead">${w('whose')}</h3>${owed}<ul class="oddswho">${who.join('')}</ul>`;
}

function gear(save: Save, now: number): string {
  // the same in every kind that has any
  const o = oddsOf(save, bayOf(save), 'safe', envOf(save, now)).gear;
  if (!o) return '';
  const qs = o.q.map(({ q, p }) => `<li class="q${q}"><span>${g(`q${q}` as GearKey)}</span><b>${chance(p)}</b></li>`);
  const each = (key: 'eachSlot' | 'eachSet', n: number): string => w(key, { n, p: chance(1 / n) });
  return `<h3 class="cuphead">${w('quality')}</h3><ul class="oddsq">${qs.join('')}</ul><p class="oddssay">${each('eachSlot', SLOTS.length)}<br>${each('eachSet', SETS.length)}</p>`;
}

export function openOdds(app: HTMLElement, save: Save): void {
  const page = openPage(app, w('odds'), '');
  page.el.classList.add('oddspage');
  const body = page.el.querySelector('.pbody') as HTMLElement;
  // X06: a crate or a card to a frame
  const draw = (): void =>
    void patchParts(body, oddsHtml(save, gameNow()), { lists: '.oddskinds, .oddswho', few: 2 }).then(() =>
      fill(body, 0xf2c230),
    );
  scrollHint(page.el);
  soon(() => {
    draw();
    // the newer weapons' names and models come with the rivals' chunk
    soon(() => {
      if (!whoseOdds(save, bayOf(save), 'iron', envOf(save, gameNow())).some((x) => wantsRivals(x.id))) return;
      void loadRivals().then(() => {
        if (page.el.isConnected) draw();
      });
    });
  });
}
