// G21: the hunt's page: the week's boss on a poster, one green button that starts the next run, the week's best
// three and the three lines they are on their way over. The same page stands over the results when a run is over,
// with what it knocked off on top. The rules are src/lab/hunt/rules.ts, the way into the race and back
// src/lab/hunt/flow.ts.

import '../../style.hunt.css';
import '../../style.gear.css';
import { gameNow } from '../../clock';
import { cue } from '../../cues';
import { money, num } from '../../i18n';
import { className, coreWord, loadWords, wordsOf } from '../../i18n/lab';
import type { HuntKey } from '../../i18n/lab/hunt/en.hunt';
import type { LobbyKey } from '../../i18n/lab/lobby/en.lobby';
import { loadLate } from '../../i18n/late';
import { purse } from '../../lab/core/around';
import type { Host } from '../../lab/core/dept';
import { power } from '../../lab/core/power';
import { lab, type LabEnd } from '../../lab/core/run';
import * as R from '../../lab/hunt/rules';
import { type Hunt, huntOf, sumOf } from '../../lab/hunt/state';
import {
  askedFor,
  bossIn,
  BOSSES,
  cellOf,
  EXAMINER,
  FULL,
  KEEP,
  LINES,
  over,
  type Prize,
  PRIZES,
} from '../../lab/hunt/table';
import { load } from '../../lazy';
import type { Save } from '../../meta';
import { classRoad, riderLabel, stageName } from '../../names';
import { ROSTER } from '../../sim/config';
import { icon } from '../icons';
import { loadRoads } from '../sceneryLoad';
import { armer } from '../arm';
import { after as soon } from '../inTurn';
import { tap } from '../patch';
import { patchParts } from '../patchParts';
import { openPage } from '../subpage';
import { pieceTile } from './gearArt';
import { poster, rail } from './huntArt';
import { makeRows } from './rows';
import { weekEnds } from './weekEnds';

const w = wordsOf<HuntKey>('hunt');

/** A run that is just over, and the way home from it. */
interface After {
  done: R.Done;
  end: Promise<LabEnd | null>;
  home: () => void;
}

const bossName = (b: number): string => (b === EXAMINER ? w('judge') : riderLabel(ROSTER[BOSSES[b].who - 1].name));

/** "Crash data +60 · Cards +3". */
function thingsHtml(z: Partial<Prize>): string {
  const one = (k: 'data' | 'cards' | 'gear'): string =>
    z[k] ? `<span>${coreWord(k)} <b>+${num(z[k] ?? 0)}</b></span>` : '';
  return one('data') + one('cards') + one('gear');
}

/** What lines have just paid. */
function paidHtml(title: string, p: R.Paid): string {
  const tiles = p.gear.map((g) => pieceTile(g.slot, g)).join('');
  return `<div class="hupaid"><b>${title}</b><div class="huthings">${thingsHtml({ data: p.data, cards: p.cards?.n, gear: p.gear.length })}</div>${tiles ? `<div class="hutiles">${tiles}</div>` : ''}</div>`;
}

/** The run just ridden. */
function doneHtml(d: R.Done): string {
  return `<div class="hudone"><small>${w('off')}</small><b class="huoff">${num(d.score)}</b><b>+${money(d.cash)}</b>
    <small>${w('bars', { n: num(d.bars) })}</small><small>${d.counts ? w('hit') : w('miss')}</small></div>${d.paid.n ? paidHtml(w('new'), d.paid) : ''}`;
}

/** How far the week is, in words. */
function goingHtml(sum: number): string {
  const n = over(sum);
  return n === LINES.length ? w('done') : w('more', { n: num(LINES[n] - sum) });
}

function weekHtml(p: Hunt): string {
  const sum = sumOf(p);
  const runs = Array.from({ length: KEEP }, (_, i) => `<b>${p.top[i] === undefined ? '–' : num(p.top[i])}</b>`);
  const lines = LINES.map((l, i) => {
    const ok = sum >= l;
    return `<li class="${ok ? 'ok' : ''}"><b>${num(l)}</b><div class="huthings">${thingsHtml(PRIZES[i])}</div>${ok ? '<i class="hutick"></i>' : ''}</li>`;
  });
  return `<div class="cuphead">${w('runs', { n: KEEP })}</div><div class="huruns">${runs.join('')}<span>${w('sum')} <b>${num(sum)}</b></span></div>
    <div class="cuphead">${w('lines')}</div>${rail(sum, LINES)}<div class="hunote hugoing">${goingHtml(sum)}</div><ol class="hulines">${lines.join('')}</ol>`;
}

/** The whole page. */
export function huntHtml(save: Save, last: R.Paid | null, done: R.Done | null): string {
  const p = huntOf(save);
  const now = gameNow();
  const { cls, tier } = cellOf(p.lv);
  const b = bossIn(p.w);
  const { who, div, road } = BOSSES[b];
  const mine = power(lab, save, now);
  const asks = askedFor(p.lv);
  const where = road === undefined ? classRoad(div, cls, tier) : stageName(0, 0, 0, 0, road);
  const next = bossIn(p.w + 1);
  return `<div class="hulead">${done ? doneHtml(done) : ''}${last ? paidHtml(w('last'), last) : ''}
      <div class="huhead">${poster(who, b === EXAMINER)}<div><b>${bossName(b)}</b><span class="hulv${p.up ? ' up' : ''}">${w('lv', { n: p.lv })}${p.up ? icon('up') : ''}</span><small>${weekEnds(p.w, now)}</small></div></div>
      ${p.up && !p.n ? `<div class="hunote huup">${w('up')}</div>` : ''}
      <div class="hupower ${mine >= asks ? 'ok' : 'short'}"><span>${w('asks')} <b>${num(asks)}</b></span><span>${w('yours')} <b>${num(mine)}</b></span></div>
      <button class="primary hugo">${w('go', { n: p.n + 1 })}</button>
      <div class="huroad"><span>${where} · ${className(cls)}</span><b>${w('pay', { n: money(R.runPay(p.lv, div, FULL)) })}</b></div>
      <div class="hunote">${w('what')}</div></div>
    <div class="huinfo">${weekHtml(p)}
      <div class="hunote">${w('all')}</div>
      <div class="hunext">${poster(BOSSES[next].who, next === EXAMINER)}<span>${w('next')}<b>${bossName(next)}</b></span></div>
      <div class="hunote">${w('leave')}</div><div class="hurows"></div></div>`;
}

/** The way into the race: it brings the race's end, its bar and the lobby along, so it is fetched next to the page. */
const wayIn = (loud: boolean) =>
  load(
    'lab.hunt.flow',
    () => Promise.all([import('../../lab/hunt/flow'), import('./huntBar'), import('./lobbyPage')]),
    { loud },
  );

/** The roads of the level's licence, or the examiner's own, which comes with class S's (src/view/zones/packs.ts). */
const roads = (p: Hunt): Promise<void> => loadRoads(BOSSES[bossIn(p.w)].road === undefined ? cellOf(p.lv).cls : 6);

export function open(host: Host): void {
  void wayIn(false); // there by the time the button is tapped
  // the late words are another chunk's (src/lab/core/open.ts fetches a page's own)
  void Promise.all([loadWords('core'), loadLate()]).then(() => soon(() => show(host, null)));
}

function show(host: Host, after: After | null): void {
  const save = host.save as Save;
  host.app.querySelector('.huntpage')?.remove();
  const page = openPage(host.app, wordsOf<LobbyKey>('lobby')('hunt'), '<div class="hupage"></div>');
  page.el.classList.add('huntpage');
  const body = page.el.querySelector<HTMLElement>('.hupage');
  if (!body) return;
  const arm = armer(after !== null);
  let rows: HTMLElement | null = null;

  if (after) {
    if (after.done.paid.n) cue('coin');
    // over the results: the way out of here is the way home
    const leave = (): void => {
      page.close();
      after.home();
    };
    const back = page.el.querySelector<HTMLElement>('.back');
    if (back) back.onclick = leave;
    page.el.onclick = (e) => {
      if (e.target === page.el) leave();
    };
    void after.end
      .then((e) => (e ? makeRows(e) : null))
      .then((el) => {
        rows = el;
        if (el) body.querySelector('.hurows')?.replaceChildren(el);
        purse(page.el, save); // what the departments paid for the race is in it now
      });
  }

  const was = huntOf(save).w;
  const last = R.turn(save, gameNow());
  if (last) cue('coin');
  if (huntOf(save).w !== was) host.changed();
  void roads(huntOf(save));

  function draw(): void {
    if (!body) return;
    void patchParts(body, huntHtml(save, last, after?.done ?? null), { lists: '.huinfo', each: wire });
    purse(page.el, save);
    arm(body.querySelector<HTMLButtonElement>('.hugo'));
  }

  function wire(): void {
    if (!body) return;
    if (rows) body.querySelector('.hurows')?.replaceChildren(rows);
    const go = body.querySelector<HTMLButtonElement>('.hugo');
    if (!go) return;
    tap(go, async () => {
      go.disabled = true;
      const [m] = await Promise.all([wayIn(true), roads(huntOf(save))]);
      if (!page.el.isConnected) return; // left while it came
      const p = huntOf(save);
      const who = bossName(bossIn(p.w));
      const off = m?.[0].ride(save, {
        name: `${who} · ${w('lv', { n: p.lv })}`,
        rule: w('rule'),
        who,
        bar: (hp) => m[1].huntBar(host.app, who, hp),
        show: (done, end, home) => show(host, { done, end, home }),
      });
      if (!off) return draw();
      page.close();
      m?.[2].closeLobby();
    });
  }
  if (after) draw();
  else soon(draw); // the page itself is one task, and what is on it the next (X06)
}
