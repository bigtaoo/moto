// The two pickers that let the player say where they race (3.3.69): the free race's track and stake, and
// which division this season's next cup is run at. Both are a list of stages on a second-level page, and
// both are the same list: everywhere the career has been.

import { icon } from './icons';
import { openPage } from './subpage';
import { t, money } from '../i18n';
import { tl } from '../i18n/late';
import { FREE_BACK, type Free } from '../free';
import { scenes, freeStakes, type Scene } from '../freeTracks';
import { reached } from '../garageRules';
import type { Save } from '../meta';
import { ghostBlock, ghostMark, wireGhost, type Stage } from './freeGhost';

/** One stage as a tile: its name, the odds it pays at, and a mark on the one the cup is at. */
const sceneTile = (s: Scene, i: number, odds: boolean, mark = ''): string =>
  `<button class="shift pick${s.here ? ' on' : ''}" data-i="${i}"><span>${icon('flag')} ${s.name}</span>
    <small>${odds ? tl('sceneOdds', { n: s.edge.toFixed(2) }) : s.here ? tl('sceneHere') : tl('scenePurse', { n: s.prize.toFixed(1) })}${mark}</small></button>`;

/** The part of a tile a race is made of. */
const track = (s: Stage): Stage => ({ div: s.div, tier: s.tier, ...(s.road === undefined ? null : { road: s.road }) });

/** Wire every tile on a page to `go`, and close the page behind it. */
function wirePicks(page: { el: HTMLElement; close: () => void }, go: (i: number) => void): void {
  for (const b of page.el.querySelectorAll<HTMLButtonElement>('.pick')) {
    b.onclick = () => {
      page.close();
      go(Number(b.dataset.i));
    };
  }
}

/**
 * The free race: pick the stake, then the track. The stake is a share of what the player has, so the bet
 * keeps up with the career; the tiles quote the odds, which fall away on a stage the career has outgrown.
 */
export function openFree(app: HTMLElement, save: Save, go: (f: Free) => void): void {
  const list = scenes(save);
  // 0 first and chosen by default: riding a track the player likes must cost nothing. A stake is something
  // they go out of their way to put up, and at an outgrown stage it is a bad bet -- which is the point.
  const bets = [0, ...freeStakes(save)];
  let bet = 0;
  const rules = tl('freeRules', { a: FREE_BACK[0].toFixed(1), b: FREE_BACK[1].toFixed(1), c: FREE_BACK[2].toFixed(1) });
  const chip = (b: number): string =>
    `<button class="bet${b === bet ? ' on' : ''}" data-b="${b}">${b === 0 ? tl('freeNoStake') : money(b)}</button>`;
  const tiles = (): string => list.map((s, i) => sceneTile(s, i, bet > 0, ghostMark(s))).join('');
  const body = `<p class="ptip">${rules} ${tl('freeEase')}</p>
      <div class="bets">${bets.map(chip).join('')}</div>
      <div class="tiles scenes">${tiles()}</div>${ghostBlock()}`;
  const page = openPage(app, t('freeRace'), body);
  const grid = page.el.querySelector('.scenes') as HTMLElement;
  const wire = (): void => wirePicks(page, (i) => go({ ...track(list[i]), stake: bet }));
  // the stakes alone: the challenge code's button (freeGhost.ts) looks the same, and staked NaN (3.3.267)
  const chips = page.el.querySelectorAll<HTMLButtonElement>('.bets .bet');
  for (const b of chips) {
    b.onclick = () => {
      bet = Number(b.dataset.b);
      for (const o of chips) o.classList.toggle('on', o === b);
      // with nothing at stake the odds mean nothing: the tiles go back to quoting the stage's purse
      grid.innerHTML = tiles();
      wire();
    };
  }
  wire();
  // S15: a friend's dare is ridden for nothing at stake, whatever chip is lit
  wireGhost(page.el, list, (s) => {
    page.close();
    go({ ...track(s), stake: 0 });
  });
}

/** Where the next cup runs: this season's divisions, as far as the career has climbed. */
export function openStop(app: HTMLElement, save: Save, go: (div: number) => void): void {
  const list = scenes(save).filter((s) => s.tier === save.tier && s.div <= reached(save) && s.road === undefined);
  const body = `<p class="ptip">${tl('stopTip')}</p>
    <div class="tiles scenes">${list.map((s, i) => sceneTile(s, i, false)).join('')}</div>`;
  wirePicks(openPage(app, t('stopPick'), body), (i) => go(list[i].div));
}
