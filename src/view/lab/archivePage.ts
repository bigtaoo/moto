// G04: the archive's page: the dummy's level, the gifts that wait (an old career's back pay is taken here in one
// tap), what a race is worth, and the road ahead level by level.

import { num } from '../../i18n';
import { wordsOf } from '../../i18n/lab';
import type { LobbyKey } from '../../i18n/lab/lobby/en.lobby';
import { standOf, trainPoints } from '../../lab/archive/levels';
import { type Loot, waiting } from '../../lab/archive/pay';
import { giftAt, TITLE_AT, XP } from '../../lab/archive/road';
import { claim } from '../../lab/archive/rules';
import type { Host, LabSave } from '../../lab/core/dept';
import { classOf } from '../../lab/core/price';
import { icon } from '../icons';
import { openPage } from '../subpage';
import { gearLoad } from '../talk';
import { bar, giftLines, lines, lootLines, w } from './archiveLoot';

/** Levels of the road shown past the player's own; the ones that give something of their own are listed
 *  however far off they are. */
const AHEAD = 12;

function levels(lv: number): number[] {
  const out: number[] = [];
  for (let n = Math.max(2, lv); n <= lv + AHEAD; n++) out.push(n);
  for (let n = Math.ceil((lv + AHEAD + 1) / 10) * 10; n <= TITLE_AT; n += 10) out.push(n);
  return out;
}

function step(save: LabSave, n: number, lv: number): string {
  const cls = `${n <= lv ? 'done' : n === lv + 1 ? 'next' : ''}${n % 10 === 0 ? ' big' : ''}`;
  return `<li class="${cls}"><b class="lvn">${num(n)}</b><ul>${lines(giftLines(giftAt(n, classOf(save)), save))}</ul></li>`;
}

function body(save: LabSave, got: Loot | null): string {
  const { lv, have, cost } = standOf(save);
  const held = waiting(save);
  const points = trainPoints(save);
  // one star for every ten levels past the title
  const stars = lv >= TITLE_AT ? icon('star').repeat(Math.min(10, 1 + Math.floor((lv - TITLE_AT) / 10))) : '';
  return (
    `<div class="lablv"><b class="lvn">${num(lv)}</b>` +
    `<div class="lvhead"><span>${lv >= TITLE_AT ? `${w('title')} ${stars}` : w('level', { n: num(lv) })}</span>` +
    `<em>${w('xp', { n: num(have), m: num(cost) })}</em></div>${bar(0, have / cost, false)}</div>` +
    (held ? `<button class="primary lvclaim">${w('claim', { n: num(held) })}</button>` : '') +
    (got ? `<div class="lvgot"><h3>${w('got')}</h3><ul>${lines(lootLines(got, true))}</ul></div>` : '') +
    `<p class="lvearn">${w('earn', { a: XP.finish, b: XP.place[0], c: XP.ko, d: XP.fall })}</p>` +
    (points ? `<p class="lvearn"><b>${w('points', { n: num(points) })}</b></p>` : '') +
    `<div class="cuphead">${w('ahead')}</div><ol class="lvroad">${levels(lv)
      .map((n) => step(save, n, lv))
      .join('')}</ol>`
  );
}

export function open(host: Host): void {
  const { app, save } = host;
  const page = openPage(app, wordsOf<LobbyKey>('lobby')('archive'), '');
  page.el.classList.add('archivepage');
  const at = page.el.querySelector<HTMLElement>('.pbody');
  if (!at) return;
  let got: Loot | null = null;
  const draw = (): void => {
    at.innerHTML = body(save, got);
    const b = at.querySelector<HTMLButtonElement>('.lvclaim');
    if (!b) return;
    b.onclick = () => {
      got = claim(save);
      if (got) host.changed();
      draw();
    };
  };
  draw();
  // four of the weapons are named in the rivals' words
  void gearLoad().then(draw);
}
