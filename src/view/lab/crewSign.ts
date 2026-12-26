// G13: the contract, on a sheet of its own. An old rival, still in his own colours and still cross, and three
// clauses; the player signs, he signs, the stamp comes down, he is in the crew's teal and bib with another tune
// -- and then he takes the pen and adds four words to clause two. All of it is CSS (src/style.crew.css), so the
// way on is there from the moment the ink is, and calm motion shows the sheet as it ends up.

import { getLang, money } from '../../i18n';
import type { Lines } from '../../i18n/talk.en';
import type { Host } from '../../lab/core/dept';
import { nameOf, sign, signable, signCost } from '../../lab/crew/rules';
import { load } from '../../lazy';
import type { Save } from '../../meta';
import { tap } from '../patch';
import { openPage } from '../subpage';
import { hand, portrait, w } from './crewArt';

// the rivals' own lines, the ones they say on the road (src/view/talk.ts keeps its table to itself)
const FILES = import.meta.glob<Lines>('../../i18n/talk.*.ts', { import: 'LINES' });
let lines: { lang: string; said: Lines } | null = null;

/** Fetch what they say in the player's language: the sheet opens without it if it did not come. */
export async function loadLines(): Promise<void> {
  const lang = getLang();
  const file = FILES[`../../i18n/talk.${lang}.ts`];
  if (lines?.lang === lang || !file) return;
  const said = await load(`talk.${lang}`, file, { loud: false });
  if (said) lines = { lang, said };
}
/** What `id` says to being hit: how he and the player have been getting on. */
const cross = (id: number): string => (lines?.lang === getLang() ? lines.said[id - 1][2] : '');

/** The sheet, before the signature and after. */
export function sheetHtml(save: Save, id: number, signed: boolean): string {
  const name = nameOf(id);
  const was = cross(id);
  const clause = (n: number, html: string): string => `<li><b>${n}.</b><span>${html}</span></li>`;
  return (
    `<div class="crsheet${signed ? ' signed' : ''}"><div class="crhead"><span class="crwho">${portrait(id, false)}${signed ? portrait(id, true) : ''}</span>` +
    `<div><b>${name}</b><span class="crsays">${was ? `<q class="was">${was}</q>` : ''}${signed ? `<q class="now">${w(`p${id}` as 'p1')}</q>` : ''}</span></div></div>` +
    `<ol class="crclauses">${clause(1, w('c1'))}${clause(2, `${w('c2')}${signed ? ` <em>${w('c2x')}</em>` : ''}`)}${clause(3, w('c3'))}</ol>` +
    `<div class="crink"><span>${signed ? hand(id) : ''}</span><small>${name}</small>${signed ? `<strong><b${w('signed').length > 9 ? ' class="long"' : ''}>${w('signed')}</b></strong>` : ''}</div></div>` +
    (signed
      ? `<button class="primary crwork">${w('toWork')}</button>`
      : `<button class="primary crsign"${signable(save, id) ? `>${w('sign', { n: money(signCost(save)) })}` : ` disabled>${w('noCash')}: ${money(signCost(save))}`}</button>`)
  );
}

/** Open `id`'s contract; `then` is called the moment it is signed, with the save changed and not yet stored. */
export function openContract(host: Host, id: number, then: () => void): void {
  const save = host.save as Save;
  const { el, close } = openPage(host.app, w('paper'), sheetHtml(save, id, false));
  el.classList.add('crewpage', 'contract');
  const body = el.querySelector('.pbody') as HTMLElement;
  const go = body.querySelector<HTMLButtonElement>('.crsign');
  if (go)
    tap(go, () => {
      if (!sign(save, id)) return;
      then();
      body.innerHTML = sheetHtml(save, id, true);
      const work = body.querySelector<HTMLButtonElement>('.crwork');
      if (!work) return;
      work.onclick = close;
      work.focus({ preventScroll: true });
    });
  go?.focus({ preventScroll: true });
}
