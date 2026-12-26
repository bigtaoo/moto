// G20: the league's page: the group and the place in it, one green button that rides the week's next race, and the
// board around the player. Last week's result stands on top the first time it is looked at. The same page stands
// over the results when a race is over. The rules are src/lab/league/rules.ts, the way into the race and back
// src/lab/league/flow.ts.

import '../../style.league.css';
import '../../style.gear.css';
import '../../style.box.css';
import { gameNow, holding } from '../../clock';
import { cue } from '../../cues';
import { money, num, ord, t } from '../../i18n';
import { className, coreWord, loadWords, wordsOf } from '../../i18n/lab';
import type { LeagueKey } from '../../i18n/lab/league/en.league';
import type { LobbyKey } from '../../i18n/lab/lobby/en.lobby';
import { loadLate, tl } from '../../i18n/late';
import { purse } from '../../lab/core/around';
import type { Host } from '../../lab/core/dept';
import { power } from '../../lab/core/power';
import { lab, type LabEnd } from '../../lab/core/run';
import { unpack } from '../../lab/gear/piece';
import { type Dummy, meetOf } from '../../lab/league/field';
import * as R from '../../lab/league/rules';
import { type Last, leagueOf } from '../../lab/league/state';
import { askedFor, cellOf, DOWN, DOWN_FROM, FIELD, GROUPS, KEEP, PRIZES, prizeOf, UP } from '../../lab/league/table';
import { load } from '../../lazy';
import type { Save } from '../../meta';
import { classRoad } from '../../names';
import { LEAGUE_PAINTS } from '../../wardrobe';
import { icon } from '../icons';
import { lookName, swatch } from '../lookArt';
import { loadRoads } from '../sceneryLoad';
import { armer } from '../arm';
import { after as soon } from '../inTurn';
import { tap } from '../patch';
import { patchParts } from '../patchParts';
import { openPage } from '../subpage';
import { crate } from './boxArt';
import { pieceTile } from './gearArt';
import { badge, ladder } from './leagueArt';
import { loadTitle, titleOf } from './playerTitle';
import { makeRows } from './rows';
import { weekEnds } from './weekEnds';

const w = wordsOf<LeagueKey>('league');

/** A race that is just over, and the way home from it. */
interface After {
  done: R.Done;
  end: Promise<LabEnd | null>;
  home: () => void;
}

/** "Steel group". */
export const groupName = (g: number): string => w('group', { g: w(`g${g}` as LeagueKey) });
/** On the road there is room for the lab and the number. */
const tagName = (d: Dummy): string => `${w(`lab${d.lab}` as LeagueKey)} ${d.no}`;
const dummyName = (d: Dummy): string => w('dummy', { lab: w(`lab${d.lab}` as LeagueKey), n: d.no });
const place = (n: number): string => t('place', { o: ord(n) });

/** How many lines the board has around the player before it is asked for all of them. */
const AROUND = 3;

/** The board: all of it, or the lines around the player, whose own has the title they earned (§3.3.210). */
export function boardHtml(lines: readonly R.Line[], g: number, all: boolean, title = ''): string {
  const at = lines.findIndex((l) => !l.dummy);
  const from = all ? 0 : Math.max(0, Math.min(at - AROUND, FIELD - 2 * AROUND - 1));
  const shown = all ? lines : lines.slice(from, from + 2 * AROUND + 1);
  const row = (l: R.Line): string => {
    const name = l.dummy ? dummyName(l.dummy) : `${t('you')}${title && `<small>${title}</small>`}`;
    const line = l.place === UP ? ' up' : g >= DOWN_FROM && l.place === FIELD - DOWN ? ' down' : '';
    return `<li class="${l.dummy ? '' : 'me'}${line}"><b>${l.place}</b><span>${name}${l.foe ? icon('target') : ''}</span><em>${l.up ? `+${num(l.up)}` : ''}</em><b>${num(l.pts)}</b></li>`;
  };
  return `<ol class="lgboard" start="${from + 1}">${shown.map(row).join('')}</ol>${
    all ? '' : `<button class="lgall">${w('all', { n: FIELD })}</button>`
  }`;
}

const things = (boxes: { iron?: number; safe?: number; paper?: number }): string =>
  (['safe', 'iron', 'paper'] as const)
    .filter((k) => boxes[k])
    .map((k) => crate(k, 'shut'))
    .join('');

function prizesHtml(g: number): string {
  const rows = PRIZES.map((p, i) => {
    const from = i ? PRIZES[i - 1].to + 1 : 1;
    const n = Object.values(p.boxes).reduce((a, b) => a + b, 0);
    return `<li><b>${from === p.to ? from : `${from}–${p.to}`}</b><span>${things(p.boxes)}${n > 1 ? `×${n}` : ''}</span><span>${p.gear ? `${icon('bag')} ${coreWord('gear')} ×${p.gear}` : ''}</span></li>`;
  });
  const paint = LEAGUE_PAINTS[g];
  return `<ul class="lgprizes">${rows.join('')}</ul>
    <div class="lgpaint">${swatch(paint)}<span>${w('paint', { n: UP, p: lookName('paint', paint) })}</span></div>`;
}

/** The week that is over: the place, what it gave, and the group from here on. */
export function lastHtml(l: Last): string {
  const gear = l.gear.map((n) => unpack(n)).map((p) => (p ? pieceTile(p.slot, p) : ''));
  const { boxes } = prizeOf(l.place);
  const n = Object.values(boxes).reduce((a, b) => a + b, 0);
  const to = groupName(l.g + l.move);
  const move = l.move > 0 ? w('rose', { g: to }) : l.move < 0 ? w('fell', { g: to }) : w('stay');
  return `<div class="lglast${l.move > 0 ? ' rose' : ''}">${badge(l.g + l.move)}<div><small>${w('last')} · ${w('pts', { n: num(l.pts) })}</small><b>${place(l.place)}</b><span>${move}</span></div>
    <div class="lggot">${things(boxes)}${n > 1 ? `<b>×${n}</b>` : ''}${gear.join('')}${l.paint ? swatch(LEAGUE_PAINTS[l.g]) : ''}</div></div>`;
}

/** The race just ridden. */
function doneHtml(d: R.Done): string {
  const climb = d.was ? `${d.was} → ${d.is}` : `${d.is}`;
  return `<div class="lgdone${d.counts ? ' ok' : ''}"><b>${place(d.place)}</b><b class="lgpts">+${w('pts', { n: num(d.pts) })}</b><b>+${money(d.cash)}</b>
    <small>${d.counts ? w('hit') : w('miss')}</small><small class="lgclimb">${icon('flag')} ${climb}</small></div>`;
}

/** The whole page. */
export function leagueHtml(save: Save, last: Last | null, done: R.Done | null, all: boolean): string {
  const p = leagueOf(save);
  const now = gameNow();
  const { cls, tier } = cellOf(p.g);
  const meet = meetOf(p.w, p.g, p.n);
  const at = R.placeOf(p, now);
  const mine = power(lab, save, now);
  const asks = askedFor(p.g);
  return `<div class="lglead">${done ? doneHtml(done) : ''}${last ? lastHtml(last) : ''}
      <div class="lghead">${badge(p.g)}<div><b>${groupName(p.g)}</b><span>${at ? `${place(at)} / ${FIELD}` : w('none')}</span><small>${weekEnds(p.w, now)}</small></div></div>
      ${holding() ? `<div class="lgnote">${tl('dayHeldWhy')}</div>` : ''}<div class="lgpower ${mine >= asks ? 'ok' : 'short'}"><span>${w('asks')} <b>${num(asks)}</b></span><span>${w('yours')} <b>${num(mine)}</b></span></div>
      <button class="primary lggo">${w('go', { n: p.n + 1 })}</button>
      <div class="lgroad"><span>${classRoad(meet.div, cls, tier)} · ${className(cls)}</span><b>${w('win', { n: money(R.racePay(p.g, meet.div, 1)) })}</b></div>
      <div class="lgnote">${w('keep', { n: p.n, m: KEEP })}</div>
      <div class="lgnote lgai">${icon('user')}<span>${w('ai')}</span></div></div>
    <div class="lginfo"><div class="cuphead">${w('board')}<small>${w('since')}</small></div>${boardHtml(R.board(p, now), p.g, all, titleOf(save))}
      <div class="lgnote">${icon('target')} ${w('next')}</div>
      <ul class="lgmoves"><li class="up">${w('up', { n: UP })}</li>${p.g >= DOWN_FROM ? `<li class="down">${w('down', { n: DOWN })}</li>` : ''}</ul>
      <div class="cuphead">${w('prizes')}</div>${prizesHtml(p.g)}
      ${ladder(
        p.g,
        GROUPS.map((_, g) => groupName(g)),
      )}<div class="lgnote">${w('leave')}</div><div class="lgrows"></div></div>`;
}

/** The way into the race: it brings the race's end and the lobby along, so it is fetched next to the page. */
const wayIn = (loud: boolean) =>
  load('lab.league.flow', () => Promise.all([import('../../lab/league/flow'), import('./lobbyPage')]), { loud });

export function open(host: Host): void {
  void wayIn(false); // there by the time the button is tapped
  // the gear's and the looks' words are other chunks' (src/lab/core/open.ts fetches a page's own)
  void Promise.all([loadWords('gear'), loadLate(), loadTitle(host.save as Save)]).then(() =>
    soon(() => show(host, null)),
  );
}

function show(host: Host, after: After | null): void {
  const save = host.save as Save;
  host.app.querySelector('.leaguepage')?.remove();
  const page = openPage(host.app, wordsOf<LobbyKey>('lobby')('league'), '<div class="lgpage"></div>');
  page.el.classList.add('leaguepage');
  const body = page.el.querySelector<HTMLElement>('.lgpage');
  if (!body) return;
  const arm = armer(after !== null);
  let all = false;
  let rows: HTMLElement | null = null;

  if (after) {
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
        if (el) body.querySelector('.lgrows')?.replaceChildren(el);
        purse(page.el, save); // what the departments paid for the race is in it now
      });
  }

  const turned = R.turn(save, gameNow());
  const last = R.unseen(save);
  if (last) {
    R.see(save);
    if (last.move > 0) cue('coin');
  }
  if (turned || last) host.changed();
  void loadRoads(cellOf(leagueOf(save).g).cls); // the roads of the group's licence (G18a)

  function draw(): void {
    if (!body) return;
    const html = leagueHtml(save, last, after?.done ?? null, all);
    void patchParts(body, html, { lists: '.lginfo', first: all ? '.lgboard' : '', each: wire });
    purse(page.el, save);
    arm(body.querySelector<HTMLButtonElement>('.lggo'));
  }

  function wire(): void {
    if (!body) return;
    if (rows) body.querySelector('.lgrows')?.replaceChildren(rows);
    const go = body.querySelector<HTMLButtonElement>('.lggo');
    if (go)
      tap(go, async () => {
        go.disabled = true;
        const m = await wayIn(true);
        if (page.el.isConnected === false) return; // left while it came
        const off = m?.[0].ride(save, {
          name: w('pill', { n: leagueOf(save).n + 1 }),
          who: tagName,
          show: (done, end, home) => show(host, { done, end, home }),
        });
        if (!off) return draw();
        page.close();
        m?.[1].closeLobby();
      });
    const more = body.querySelector<HTMLButtonElement>('.lgall');
    if (more)
      tap(more, () => {
        all = true;
        draw();
      });
  }
  if (after) draw();
  else soon(draw); // the page itself is one task, and what is on it the next (X06)
}
