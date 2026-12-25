// The player's profile (S11): a page of their own numbers off the title card's corner icon, in its own
// chunk. What it shows comes from the save: the races, wins and KOs the achievements already counted, and
// what src/profile.ts counts from S11 on -- the longest KO chain, the best place in each division, the
// rides ridden, and how the player has finished against each rival.

import { openPage } from './subpage';
import type { Save } from '../meta';
import { riderName } from '../cup';
import { BREAK_AT } from '../feud';
import { favRide } from '../profile';
import { t, num, ord, type Key } from '../i18n';
import { tl } from '../i18n/late';
import { rideName } from '../rideText';
import { loadTitle, titlesOf } from './lab/playerTitle';

const row = (k: string, v: string): string => `<div class="tl"><span>${k}</span><b>${v}</b></div>`;

/** The page's body, as HTML. */
export function profileHtml(save: Save): string {
  const p = save.prof;
  const ride = favRide(p);
  const title = titlesOf(save).join('<br>');
  let out =
    (title && `<div class="tl metitle"><span>${t('you')}</span><b>${title}</b></div>`) +
    row(tl('pRaces'), num(save.races)) +
    row(tl('pWins'), num(save.life.wins)) +
    row(tl('pKos'), num(save.life.kos)) +
    row(tl('pChain'), num(p.chain)) +
    row(tl('pRide'), ride < 0 ? '–' : rideName(ride));
  out += `<h3>${tl('pBest')}</h3>`;
  out += p.place.map((_, i) => row(t(`div${i}` as Key), p.place[i] ? ord(p.place[i]) : '–')).join('');
  // the rivals the player has raced, most raced first
  const met = p.ahead
    .map((_, id) => id)
    .slice(1)
    .filter((id) => p.ahead[id] + p.behind[id] > 0)
    .sort((a, b) => p.ahead[b] + p.behind[b] - (p.ahead[a] + p.behind[a]));
  if (met.length) {
    out += `<h3>${tl('pVs')}</h3>`;
    out += met.map((id) => row(riderName(id), `${num(p.ahead[id])} – ${num(p.behind[id])}`)).join('');
  }
  const n = save.feud.nemesis;
  if (n)
    out += `<div class="tl nem"><span>${t('nem')} <b>${riderName(n.id)}</b></span><span>${t('nemRecord', { hurt: n.hurt, paid: n.paid, max: BREAK_AT })}</span></div>`;
  out += row(tl('pBroken'), num(save.feud.broken));
  return `<div class="prof">${out}</div>`;
}

/** Open the profile over `app`. */
export function openProfile(app: HTMLElement, save: Save): void {
  const page = openPage(app, t('profile'), profileHtml(save));
  // the words of a title are the archive's and the sponsors', and few have one
  void loadTitle(save).then((has) => {
    const body = page.el.querySelector('.pbody');
    if (has && body && !body.querySelector('.metitle')) body.innerHTML = profileHtml(save);
  });
  page.el.querySelector<HTMLButtonElement>('.back')?.focus({ preventScroll: true });
}
