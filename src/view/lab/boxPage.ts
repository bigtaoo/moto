// G05: the test bay's page. A crate that waits is opened by coming here: it drops, its lid comes off and its three
// things stand there to be tapped, one to keep, or all three for an ad. From the results card that is Open, then
// the pick (and, the very first time, the sign's Go in); every further crate is two taps. With none waiting the page
// says how far the next one is and where crates come from.

import '../../style.box.css';
import { countAd, labAdLeft } from '../../adCap';
import { gameNow } from '../../clock';
import { cue } from '../../cues';
import { event } from '../../funnel';
import { loadWords, wordsOf } from '../../i18n/lab';
import type { BoxKey } from '../../i18n/lab/box/en.box';
import type { LobbyKey } from '../../i18n/lab/lobby/en.lobby';
import { bayOf, type Out } from '../../lab/box/bay';
import { envOf, worth } from '../../lab/box/draw';
import { bench, collect, progress, take, waiting } from '../../lab/box/rules';
import { EVERY } from '../../lab/box/table';
import type { Host } from '../../lab/core/dept';
import type { BoxKind } from '../../lab/core/state';
import type { Purse } from '../../lab/core/wallet';
import type { Save } from '../../meta';
import { rewardedReady, showRewarded } from '../../platform';
import { icon } from '../icons';
import { loadRivals } from '../rivalsLoad';
import { openPage } from '../subpage';
import { crate, thingHtml, wantsRivals } from './boxArt';

const w = wordsOf<BoxKey>('box');
let offered = false;

export function open(host: Host): void {
  const save = host.save as Save;
  const page = openPage(host.app, wordsOf<LobbyKey>('lobby')('box'), '<div class="boxes"></div>');
  page.el.classList.add('boxpage');
  const body = page.el.querySelector<HTMLElement>('.boxes');
  if (!body) return;
  const back = (): void => page.el.querySelector<HTMLElement>('.back')?.focus({ preventScroll: true });
  const head = (kind: BoxKind, how: 'opens' | 'open', line: string): string =>
    `<div class="boxhead">${crate(kind, how)}<b>${w(kind)}</b><p>${line}</p></div>`;

  /** The crate on the bench and its three things; `now`: it opens before the player's eyes. */
  function choose(out: Out, now: boolean): void {
    if (!body) return;
    const { no } = bayOf(save);
    const ad = rewardedReady() && labAdLeft(save, 'box_all');
    const plates = out.things.map(
      (t, i) => `<button class="opt boxthing" data-pick="${i}">${thingHtml(save, worth(save, t))}</button>`,
    );
    body.className = `boxes${now ? ' fresh' : ''}`;
    body.innerHTML = `${head(out.kind, now ? 'opens' : 'open', w('pick'))}<div class="boxthings">${plates.join('')}</div>${
      ad ? `<button class="x2 boxall">${icon('play')} ${w('all')}</button>` : ''
    }`;
    body.querySelectorAll<HTMLButtonElement>('[data-pick]').forEach((b) => {
      b.onclick = () => keep(out.kind, take(save, Number(b.dataset.pick)));
    });
    const all = body.querySelector<HTMLButtonElement>('.boxall');
    if (all) all.onclick = () => void watch(out);
    if (ad && !offered) {
      offered = true;
      event('ad_offer', { placement: 'box_all' });
    }
    back();
    const late: Promise<unknown>[] = [];
    if (out.things.some((t) => t.id && wantsRivals(t.id))) late.push(loadRivals());
    if (out.things.some((t) => t.g !== undefined)) late.push(loadWords('gear'));
    if (late.length)
      void Promise.all(late).then(
        () => {
          // their pictures and names came late: only the plates still waiting for a tap are drawn again
          const at = body.querySelectorAll<HTMLElement>('[data-pick]');
          if (bayOf(save).no === no && at.length)
            out.things.forEach((t, i) => (at[i].innerHTML = thingHtml(save, worth(save, t))));
        },
        () => {},
      );
  }

  /** The ad for all three. An ad that does not pay leaves the crate as it was. */
  async function watch(out: Out): Promise<void> {
    const { no } = bayOf(save);
    body?.querySelectorAll('button').forEach((b) => (b.disabled = true));
    const ok = await showRewarded('box_all').catch(() => false);
    const b = bayOf(save);
    // the page may have been left and the crate emptied meanwhile
    if (b.no !== no || !b.out) return;
    if (!ok) return choose(out, false);
    countAd(save, 'box_all');
    keep(out.kind, take(save, 'all'));
  }

  /** What was kept, and the way to the next crate. */
  function keep(kind: BoxKind, paid: Purse[] | null): void {
    if (!body || !paid) return;
    host.changed();
    cue('coin');
    const left = waiting(save);
    body.className = 'boxes';
    body.innerHTML = `${head(kind, 'open', w('got'))}<div class="boxthings">${paid
      .map((p) => `<div class="boxthing got">${thingHtml(save, p)}</div>`)
      .join('')}</div>${left ? `<button class="primary boxnext">${w('next', { n: left })}</button>` : way()}`;
    const next = body.querySelector<HTMLButtonElement>('.boxnext');
    if (!next) return back();
    next.onclick = show;
    next.focus({ preventScroll: true });
  }

  const way = (): string => {
    const { left, done } = progress(save);
    return `<div class="boxway"><b>${w('left', { n: left })}</b><i class="boxbar"><i style="width:${(done / EVERY) * 100}%"></i></i></div>`;
  };

  /** The next crate, or the way to one. */
  function show(): void {
    if (!body) return;
    const came = collect(save);
    const b = bench(save, envOf(save, gameNow()));
    if (came || b?.fresh) host.changed(); // what was seen is what will be there after a reload
    if (b) return choose(b.out, true);
    const from: [BoxKind, string][] = [
      ['paper', w('byRaces', { n: EVERY })],
      ['iron', w('byCup')],
      ['safe', w('byTitle')],
    ];
    body.className = 'boxes';
    body.innerHTML = `${way()}<p class="boxhow">${w('how')}</p><ul class="boxfrom">${from
      .map(([k, s]) => `<li>${crate(k, 'shut')}<span><b>${w(k)}</b>${s}</span></li>`)
      .join('')}</ul>`;
    back();
  }

  show();
}
