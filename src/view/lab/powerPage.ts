// P12: what the player's power is made of, behind the number in the lobby: what everybody has, then the ride, the
// weapon and the departments with what each is worth of it (src/lab/core/share.ts). The parts come to the number.

import '../../style.power.css';
import { gameNow } from '../../clock';
import { num } from '../../i18n';
import { coreWord, wordsOf } from '../../i18n/lab';
import type { LobbyKey } from '../../i18n/lab/lobby/en.lobby';
import { power } from '../../lab/core/power';
import { type Lab, lab as game } from '../../lab/core/run';
import { BARE, shares, type Source } from '../../lab/core/share';
import type { CardId } from '../../lab/core/state';
import { inUse } from '../../lab/mods/rules';
import type { Save } from '../../meta';
import { loadRivals } from '../rivalsLoad';
import { scrollHint } from '../scrollHint';
import { openPage } from '../subpage';
import { fill } from '../thumbsLater';
import { cardFace, wantsRivals } from './boxArt';
import { deptIcon } from './deptIcons';

const w = wordsOf<LobbyKey>('lobby');

/** The ride or the weapon the player is measured by. */
const cardOf = (save: Save, of: 'ride' | 'weapon'): CardId => inUse(save).find((id) => id[0] === of[0]) ?? 'r0';

function face(save: Save, of: Source): { pic: string; name: string } {
  return of === 'ride' || of === 'weapon' ? cardFace(cardOf(save, of)) : { pic: deptIcon(of), name: w(of as LobbyKey) };
}

export function powerHtml(lab: Lab, save: Save, now: number): string {
  const all = power(lab, save, now);
  const row = (pic: string, name: string, n: string, part: number): string =>
    `<li><i class="powpic">${pic}</i><span>${name}</span><b>${n}</b><i class="powbar"><i style="width:${((part / all) * 100).toFixed(1)}%"></i></i></li>`;
  const rows = shares(lab, save, now).map(({ of, n }) => {
    const { pic, name } = face(save, of);
    return row(pic, name, `+${num(n)}`, n);
  });
  return `<p class="powall">${num(all)}</p><ul class="powrows">${row('', w('powBare'), num(BARE), BARE)}${rows.join('')}</ul><p class="powsay">${w('powWhy')}</p>`;
}

export function openPower(app: HTMLElement, save: Save): void {
  const page = openPage(app, coreWord('power'), powerHtml(game, save, gameNow()));
  page.el.classList.add('powpage');
  const body = page.el.querySelector('.pbody') as HTMLElement;
  fill(body, 0xf2c230);
  scrollHint(page.el);
  // the newer weapons' names and models come with the rivals' chunk
  if (!shares(game, save, gameNow()).some((s) => s.of === 'weapon' && wantsRivals(cardOf(save, 'weapon')))) return;
  void loadRivals().then(() => {
    if (!page.el.isConnected) return;
    body.innerHTML = powerHtml(game, save, gameNow());
    fill(body, 0xf2c230);
  });
}
