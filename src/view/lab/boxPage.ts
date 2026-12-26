// G05: the test bay's page. A crate that waits is opened by coming here: it drops, its lid comes off and its three
// things stand there to be tapped, one to keep, or all three for an ad. From the results card that is Open, then
// the pick (and, the very first time, the sign's Go in); every further crate is two taps. With none waiting the page
// says how far the next one is and where crates come from.

import '../../style.box.css';
import { gameNow } from '../../clock';
import { cue } from '../../cues';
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
import { load } from '../../lazy';
import type { Save } from '../../meta';
import { drawn } from '../drawn';
import { soon } from '../inTurn';
import { icon } from '../icons';
import { tap } from '../patch';
import { patchParts } from '../patchParts';
import { loadRivals } from '../rivalsLoad';
import { openPage } from '../subpage';
import { fill } from '../thumbsLater';
import { crate, thingHtml, wantsRivals } from './boxArt';
import { adOpen, noAd, offer, watch } from './labAd';

const w = wordsOf<BoxKey>('box');

export function open(host: Host): void {
  const save = host.save as Save;
  const page = openPage(
    host.app,
    wordsOf<LobbyKey>('lobby')('box'),
    `<div class="boxes"></div><button class="oddsgo">${w('odds')}</button>`,
  );
  page.el.classList.add('boxpage');
  const body = page.el.querySelector<HTMLElement>('.boxes');
  if (!body) return;
  // P12: always there, whatever the page is showing
  const odds = page.el.querySelector<HTMLButtonElement>('.oddsgo');
  if (odds) tap(odds, () => void load('odds', () => import('./oddsPage')).then((m) => m?.openOdds(host.app, save)));
  const back = (): void => drawn(page.el.querySelector<HTMLElement>('.back'));
  const head = (kind: BoxKind, how: 'opens' | 'open', line: string): string =>
    `<div class="boxhead">${crate(kind, how)}<b>${w(kind)}</b><p>${line}</p></div>`;

  /** Draw the page, a crate or a thing to a frame (X06); `now`: all of it anew, for it plays as it comes. */
  function paint(html: string, now: boolean, each?: () => void): Promise<void> {
    if (!body) return Promise.resolve();
    body.className = `boxes${now ? ' fresh' : ''}`;
    if (now) body.textContent = '';
    return patchParts(body, html, { lists: '.boxthings, .boxfrom', each }).then(() => fill(body, 0xf2c230));
  }

  /** The crate on the bench and its three things; `now`: it opens before the player's eyes. */
  function choose(out: Out, now: boolean): void {
    if (!body) return;
    const { no } = bayOf(save);
    const ad = adOpen(save, 'box_all');
    const plates = (): string[] =>
      out.things.map(
        (t, i) => `<button class="opt boxthing" data-pick="${i}">${thingHtml(save, worth(save, t), true)}</button>`,
      );
    const html = (): string =>
      `${head(out.kind, now ? 'opens' : 'open', w('pick'))}<div class="boxthings">${plates().join('')}</div>${
        ad ? `<button class="x2 boxall">${icon('play')} ${w('all')}</button>` : ''
      }${noAd('box_all')}`;
    const wire = (): void => {
      for (const b of body.querySelectorAll<HTMLButtonElement>('[data-pick]'))
        tap(b, () => keep(out.kind, take(save, Number(b.dataset.pick))));
      const all = body.querySelector<HTMLButtonElement>('.boxall');
      if (all) tap(all, () => void all3(out));
    };
    const there = paint(html(), now, wire);
    if (ad) offer('box_all');
    back();
    const late: Promise<unknown>[] = [];
    if (out.things.some((t) => t.id && wantsRivals(t.id))) late.push(loadRivals());
    if (out.things.some((t) => t.g !== undefined)) late.push(loadWords('gear'));
    if (late.length)
      void Promise.all([there, ...late]).then(
        () => {
          // their pictures and names came late: only the plates still waiting for a tap change
          if (bayOf(save).no === no && body.querySelector('[data-pick]')) void paint(html(), now, wire);
        },
        () => {},
      );
  }

  /** The ad for all three. An ad that does not pay leaves the crate as it was. */
  async function all3(out: Out): Promise<void> {
    const { no } = bayOf(save);
    // the page may have been left and the crate emptied meanwhile
    const here = (): boolean => bayOf(save).no === no && !!bayOf(save).out;
    let paid: Purse[] | null = null;
    const ok = await watch(save, 'box_all', body, () => here() && !!(paid = take(save, 'all')));
    if (ok) keep(out.kind, paid);
    else if (here()) choose(out, false);
  }

  /** What was kept, and the way to the next crate. */
  function keep(kind: BoxKind, paid: Purse[] | null): void {
    if (!body || !paid) return;
    host.changed();
    cue('coin');
    soon(() => kept(kind, paid));
  }

  function kept(kind: BoxKind, paid: Purse[]): void {
    if (!body) return;
    const left = waiting(save);
    const html = `${head(kind, 'open', w('got'))}<div class="boxthings">${paid
      .map((p) => `<div class="boxthing got">${thingHtml(save, p, true)}</div>`)
      .join('')}</div>${left ? `<button class="primary boxnext">${w('next', { n: left })}</button>` : way()}`;
    back();
    let was: HTMLElement | null = null;
    void paint(html, false, () => {
      const next = body.querySelector<HTMLButtonElement>('.boxnext');
      if (!next || next === was) return;
      was = next;
      tap(next, show);
      drawn(next);
    });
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
    if (b) return soon(() => choose(b.out, true));
    const from: [BoxKind, string][] = [
      ['paper', w('byRaces', { n: EVERY })],
      ['iron', w('byCup')],
      ['safe', w('byTitle')],
    ];
    void paint(
      `${way()}<p class="boxhow">${w('how')}</p><ul class="boxfrom">${from
        .map(([k, s]) => `<li>${crate(k, 'shut')}<span><b>${w(k)}</b>${s}</span></li>`)
        .join('')}</ul>`,
      false,
    );
    back();
  }

  show();
}
