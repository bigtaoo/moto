// T17 (§3.3.142): the end of a multiplayer race -- the humans side by side, each with their place, and what
// this client's own rider brought home. Every client pays its own rider into its own save (src/mpPrize.ts);
// the others' money is theirs to see, so their rows say only that it went to them. The page opens over the
// title card the race went back to, so closing it leaves the player where every other result leaves them.

import type { RaceStart } from '../../server/mpProtocol';
import { mpPay } from '../mpPrize';
import type { Save } from '../meta';
import { openPage } from '../view/subpage';
import { icon } from '../view/icons';
import { money, ord, t } from '../i18n';
import { tl } from '../i18n/late';

/** One human's line. `place` 0: out of the race (left, or never came back). */
export interface MpRow {
  seat: number;
  tag: number;
  place: number;
  me: boolean;
  /** Other humans this one finished ahead of (the ones out count as behind). */
  beat: number;
}

/**
 * The humans' standings, the best first, the ones out last. `placeOf`: where the human in a seat came as the
 * race (not the picture) ended (NetRace.placeOf).
 */
export function standings(
  placeOf: (seat: number) => number,
  start: Pick<RaceStart, 'humans' | 'tags' | 'seat'>,
  out: ReadonlySet<number>,
): MpRow[] {
  const rows = start.humans.map((seat) => {
    const left = out.has(seat);
    return {
      seat,
      tag: start.tags[seat] ?? 0,
      place: left ? 0 : placeOf(seat),
      me: seat === start.seat,
      beat: 0,
    };
  });
  const rank = (r: MpRow): number => (r.place > 0 ? r.place : 99);
  for (const r of rows) r.beat = r.place > 0 ? rows.filter((o) => o !== r && rank(o) > rank(r)).length : 0;
  return rows.sort((a, b) => rank(a) - rank(b) || a.seat - b.seat);
}

/** What this client's own row pays its save: 0 when out. */
export const ownPay = (rows: readonly MpRow[], save: Save): number => {
  const me = rows.find((r) => r.me);
  return me ? mpPay(save, me.place, me.beat) : 0;
};

/** The page's markup: the rows, then this client's money (`paid`). */
export function resultsHtml(rows: readonly MpRow[], paid: number, cap: boolean): string {
  const lines = rows
    .map((r) => {
      const name = r.me ? tl('mpYou') : tl('mpRider', { n: String(r.tag) });
      const place = r.place > 0 ? t('place', { o: ord(r.place) }) : tl('mpDnf');
      const beat = r.beat > 0 ? `<small>${tl('mpBeat', { n: r.beat })}</small>` : '';
      const prize = r.me ? `<i class="mpcash">+${money(paid)}</i>` : `<i class="mptheirs">${tl('mpTheirs')}</i>`;
      return `<div class="mprow${r.me ? ' me' : ''}${r.place > 0 ? '' : ' out'}">
        <b class="mpplace">${r.place > 0 ? r.place : '-'}</b>
        <span><b class="mpname">${icon('user')} ${name}</b><small>${place}</small>${beat}</span>${prize}</div>`;
    })
    .join('');
  return `${cap ? `<p class="ptip">${tl('mpCap')}</p>` : ''}<div class="mprows">${lines}</div>
    <button class="primary mpagain">${icon('play')} ${tl('mpQuick')}</button>`;
}

/** Open the results over `app`; `again` is the button for another quick race. */
export function openResults(
  app: HTMLElement,
  rows: readonly MpRow[],
  paid: number,
  cap: boolean,
  again: () => void,
): () => void {
  const page = openPage(app, tl('mpResults'), resultsHtml(rows, paid, cap));
  page.el.classList.add('mpres');
  (page.el.querySelector('.mpagain') as HTMLButtonElement).onclick = () => {
    page.close();
    again();
  };
  return page.close;
}
