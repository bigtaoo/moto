// T11 (§3.3.134): the progress track's page, off its tile on the More page, in its own chunk. Thirty tiers
// over a four-week period: where the player stands, what each tier gives (cash, show money, and at the top
// the period's own paint), one button that takes everything reached, how the points come and when the
// period ends. Free only (E5): there is no second row of tiers and nothing here sells anything. Tiers left
// unclaimed when the period ends are gone (src/live.ts starts the next period from nothing).

import { openPage } from './subpage';
import { icon } from './icons';
import { lookArt, lookName } from './lookArt';
import { t, money, num } from '../i18n';
import { coreWord, loadWords, wordsOf } from '../i18n/lab';
import type { BoxKey } from '../i18n/lab/box/en.box';
import { tl } from '../i18n/late';
import { liveOf } from '../live';
import { TIERS, TIER_PTS, PTS, claimable, reached, rewardAt, seasonEnd, type Reward } from '../season';
import { liveMult } from '../liveTake';
import { labAt } from '../trackLab';
import { takeTrack } from '../trackTake';
import { crate } from './lab/boxArt';
import { shy } from './lab/shy';
import type { Save } from '../meta';
import { cue } from '../cues';
import { gameNow } from '../clock';
import '../style.box.css';
import '../style.collect.css';
import '../style.live.css';

function prize(r: Reward): string {
  if (r.kind === 'cash') return `<b>+${money(r.n)}</b>`;
  if (r.kind === 'show') return `<b>+${money(r.n)}</b><small>${tl('showCash')}</small>`;
  return `${lookArt(r.look)}<b>${shy(lookName(r.look.k, r.look.i))}</b>`;
}

const boxWord = wordsOf<BoxKey>('box');

/** G22: what a tier gives for the lab, beside its prize. */
function labPrize(n: number): string {
  const r = labAt(n);
  if (r.kind === 'crate') return `${crate(r.box, 'shut')}<small>${boxWord(r.box)}</small>`;
  return `<b>+${num(r.n)}</b><small>${coreWord(r.kind)}</small>`;
}

/** The page's body. */
export function trackHtml(save: Save, now = gameNow()): string {
  const l = liveOf(save, now);
  const tk = l.trk;
  const at = reached(tk.pts);
  const into = at >= TIERS ? TIER_PTS : tk.pts - at * TIER_PTS;
  const mult = liveMult(save);
  const end = seasonEnd(tk.s);
  const hours = Math.max(0, Math.ceil((end - now) / 3_600_000));
  const head = `<div class="trkhead"><span>${icon('up')} ${tl('trkTier', { n: at, m: TIERS })}</span><i class="bar"><i style="width:${Math.round((100 * into) / TIER_PTS)}%"></i></i><small>${at >= TIERS ? tl('trkDone') : tl('trkPts', { n: into, m: TIER_PTS })}</small></div>`;
  const n = claimable(tk);
  const take = n ? `<button class="shift trkclaim"><span>${icon('star')} ${tl('trkClaim', { n })}</span></button>` : '';
  const rows: string[] = [];
  for (let i = 1; i <= TIERS; i++) {
    const r = rewardAt(i, tk.s, mult);
    const cls = i <= tk.got ? ' got' : i <= at ? ' ready' : '';
    // not `top` / `show`: src/style.css has a global `.top` (the race HUD's bar, fixed to the screen's top)
    const big = r.kind === 'look' ? ' tlook' : r.kind === 'show' ? ' tshow' : '';
    const mark = i <= tk.got ? icon('star') : i <= at ? icon('bang') : `${i * TIER_PTS}`;
    rows.push(
      `<div class="trow${cls}${big}"><em>${i}</em><span>${prize(r)}</span><span class="tlab">${labPrize(i)}</span><small>${mark}</small></div>`,
    );
  }
  const how = `<p class="ptip">${tl('trkHow', { race: PTS.race, daily: PTS.daily, week: PTS.week, event: PTS.event })}</p>`;
  return `${head}${take}<div class="cuphead">${tl('trkTiers')}<small>${tl('trkEnds', { d: Math.floor(hours / 24), h: hours % 24 })}</small></div><div class="trows">${rows.join('')}</div>${how}<p class="ptip">${tl('trkFree')}</p>`;
}

/** Open the track's page over `app`; `paid` tells the title card the cash changed. */
export function openTrack(app: HTMLElement, save: Save, paid: () => void): void {
  const draw = (): void => {
    const page = openPage(app, t('nmTrack'), trackHtml(save));
    page.el.classList.add('trkpage');
    // the next tier to take, or the next to reach, in view: the list's own scroll only (scrollIntoView would
    // also scroll the page's body and hide the tier bar on a phone)
    const box = page.el.querySelector<HTMLElement>('.trows');
    const row = box?.querySelector<HTMLElement>('.trow.ready, .trow:not(.got)');
    if (box && row)
      box.scrollTop +=
        row.getBoundingClientRect().top - box.getBoundingClientRect().top - (box.clientHeight - row.offsetHeight) / 2;
    const b = page.el.querySelector<HTMLButtonElement>('.trkclaim');
    if (b)
      b.onclick = () => {
        takeTrack(save);
        cue('coin');
        page.close();
        paid();
        draw();
      };
  };
  // the names of what the lab's part is: English at worst, and the page opens all the same
  void Promise.all([loadWords('core'), loadWords('box')]).then(draw);
}
