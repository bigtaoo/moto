// G12: the rally's page. No run: a level, what it asks for, the week's eight stages, and the green button sets off.
// A run: the next stage, or three mods of which one is taken first. The same page stands over the results when a
// stage is over, with its place and pay on top. The rules are src/lab/rally/rules.ts, the way into the race and back
// src/lab/rally/flow.ts.

import '../../style.rally.css';
import '../../style.gear.css';
import '../../style.box.css';
import { gameNow } from '../../clock';
import { cue } from '../../cues';
import { stakes } from '../../free';
import { money, num, ord, t } from '../../i18n';
import { className, coreWord, loadWords, wordsOf } from '../../i18n/lab';
import type { BoxKey } from '../../i18n/lab/box/en.box';
import type { LobbyKey } from '../../i18n/lab/lobby/en.lobby';
import type { RallyKey } from '../../i18n/lab/rally/en.rally';
import { loadLate, tl } from '../../i18n/late';
import { purse } from '../../lab/core/around';
import type { Host } from '../../lab/core/dept';
import { power } from '../../lab/core/power';
import { lab, type LabEnd } from '../../lab/core/run';
import { addsNow } from '../../lab/core/sideEnd';
import { ride } from '../../lab/rally/flow';
import { MODS } from '../../lab/rally/mods';
import { routeOf } from '../../lab/rally/route';
import * as R from '../../lab/rally/rules';
import { dry, picking, rallyOf, type Run } from '../../lab/rally/run';
import { askedFor, backFor, cellOf, GEAR_AT, LEVELS, STAGES } from '../../lab/rally/table';
import type { Save } from '../../meta';
import { classRoad } from '../../names';
import { rewardedReady } from '../../platform';
import { weekOf } from '../../weekly';
import { icon } from '../icons';
import { loadRivals } from '../rivalsLoad';
import { loadRoads } from '../sceneryLoad';
import { armer } from '../arm';
import { after as soon } from '../inTurn';
import { tap } from '../patch';
import { patchParts } from '../patchParts';
import { openPage } from '../subpage';
import { fill } from '../thumbsLater';
import { crate } from './boxArt';
import { pieceTile } from './gearArt';
import { closeLobby } from './lobbyPage';
import { chipHtml, offerHtml, routeHtml, slipsHtml } from './rallyArt';
import { makeRows } from './rows';
import { offer, watch } from './labAd';
import { sure } from './sure';
import { weekEnds } from './weekEnds';

const w = wordsOf<RallyKey>('rally');
const box = wordsOf<BoxKey>('box');

/** A stage that is just over, and the way home from it. */
interface After {
  done: R.Done;
  end: Promise<LabEnd | null>;
  home: () => void;
}

const facts = (rows: [string, string][]): string =>
  `<ul class="rafacts">${rows.map(([a, b]) => `<li><span>${a}</span><b>${b}</b></li>`).join('')}</ul>`;

/** What a run gives. */
function prizes(first: boolean): string {
  return `<ul class="raprizes"><li>${icon('bag')}<span>${w('atStages', { a: GEAR_AT[0], b: GEAR_AT[1] })}</span></li>
    <li>${crate('iron', 'shut')}<span>${w('atEnd')}</span></li>${
      first ? `<li>${crate('safe', 'shut')}<span>${w('atFirst')}</span></li>` : ''
    }</ul>`;
}

/** The week's best runs. */
function bests(save: Save): string {
  const top = R.bestOf(save, gameNow());
  if (!top.length) return '';
  return `<div class="cuphead">${w('best')}</div><ol class="rabest">${top
    .map((b) => `<li><b>${num(b.pts)}</b><span>${w('level', { n: b.lv })}</span><span>${b.n} / ${STAGES}</span></li>`)
    .join('')}</ol>`;
}

/** No run under way: the level to ride. */
export function levelHtml(save: Save, lv: number, bet: number): string {
  const { clear } = rallyOf(save);
  const now = gameNow();
  const mine = power(lab, save, now);
  const asks = askedFor(lv);
  const top = Math.min(LEVELS, clear + 1);
  const arrow = (d: number, at: 'left' | 'right'): string =>
    `<button class="ralv" data-d="${d}" aria-label="${w('level', { n: lv + d })}"${lv + d < 1 || lv + d > top ? ' disabled' : ''}>${icon(at)}</button>`;
  const bets = lv > clear ? [0, ...stakes(save.cash)] : [];
  return `<div class="ralead">
      <div class="rapick">${arrow(-1, 'left')}<span><b>${w('level', { n: lv })}</b><small>${className(cellOf(lv).cls)}${lv <= clear ? ` · ${w('cleared')}` : ''}</small></span>${arrow(1, 'right')}</div>
      <div class="rapower ${mine >= asks ? 'ok' : 'short'}"><span>${w('asks')} <b>${num(asks)}</b></span><span>${w('yours')} <b>${num(mine)}</b></span></div>
      ${
        bets.length > 1
          ? `<div class="bets">${bets.map((b) => `<button class="bet${b === bet ? ' on' : ''}" data-b="${b}">${b ? money(b) : tl('freeNoStake')}</button>`).join('')}</div>
      <div class="ranote rabet">${bet ? w('pays', { n: money(Math.round(bet * backFor(mine, lv))) }) : w('stake')}</div>`
          : ''
      }
      <button class="primary rago">${w('go')}</button>
    </div>
    <div class="rainfo"><div class="cuphead">${w('route')}<small>${weekEnds(weekOf(now), now)}</small></div>${routeHtml(routeOf(weekOf(now), lv), cellOf(lv), -1)}
      ${prizes(lv > clear)}<div class="ranote">${w('rule')}</div><div class="ranote">${w('leave')}</div>${bests(save)}</div>`;
}

/** The stage just ridden: its place, what it paid, and whether a slip went. */
function doneHtml(d: R.Done): string {
  const tiles = d.gear.map((p) => pieceTile(p.slot, p)).join('');
  return `<div class="radone${d.ok ? ' ok' : ''}"><b class="raplace">${t('place', { o: ord(d.place) })}</b>${tiles ? `<span class="ragear">${tiles}</span>` : ''}<b class="racash">+${money(d.cash)}${d.cursed ? ` <em>×2</em>` : ''}</b>
    <small>${d.ok ? w('kept') : w('lost')}</small></div>`;
}

/** The run between two stages. */
export function runHtml(save: Save, r: Run, after: R.Done | null, note: string): string {
  const offer = R.offerOf(save, addsNow(save));
  const route = routeOf(r.w, r.lv);
  const wear = Math.round(r.wear * 100);
  const cell = cellOf(r.lv);
  const head = `<div class="rahead"><b>${dry(r) ? w('dry') : w('stage', { n: r.at + 1, m: STAGES })}</b><small>${dry(r) ? '' : classRoad(route[r.at]?.div ?? 0, cell.cls, cell.tier)}</small></div>`;
  const what = dry(r)
    ? `<button class="primary raad">${icon('play')} ${w('ad')}</button><button class="raend">${w('end')}</button>`
    : offer
      ? `<div class="rasay">${w('pick')}</div><div class="raoffer">${offer.map((i) => offerHtml(MODS[i], i)).join('')}</div>`
      : `<button class="primary rago">${w('ride', { n: r.at + 1 })}</button>`;
  const picks = r.picks.map((i, k) => chipHtml(MODS[i], !!MODS[i].curse && k !== r.at - 1)).join('');
  return `<div class="ralead">${after ? doneHtml(after) : ''}${note ? `<div class="ranote warn">${note}</div>` : ''}
      ${head}<div class="rastate">${slipsHtml(r.slips)}<span class="rawear"><span>${w('damage')}</span><i><i style="width:${wear}%"></i></i><b>${wear}%</b></span></div>${what}</div>
    <div class="rainfo"><div class="cuphead">${w('level', { n: r.lv })}</div>${routeHtml(route, cell, r.at)}
      ${picks ? `<div class="cuphead">${w('have')}</div><div class="rachips">${picks}</div>` : ''}
      <div class="rarows"></div>${r.stake ? `<div class="ranote">${w('pays', { n: money(R.payOf(save, r, gameNow())) })}</div>` : ''}${dry(r) ? '' : `<button class="raquit">${w('quit')}</button>`}</div>`;
}

/** The run is over. */
export function overHtml(o: R.Over, after: R.Done | null): string {
  const rows: [string, string][] = [
    [w('ridden'), `${o.stages} / ${STAGES}`],
    [w('runCash'), money(o.cash)],
  ];
  if (o.back) rows.push([w('back'), money(o.back)]);
  rows.push([w('score'), num(o.pts)]);
  const got = [o.iron ? 'iron' : null, o.safe ? 'safe' : null].flatMap((k) => (k ? [k as 'iron' | 'safe'] : []));
  return `<div class="ralead">${after ? doneHtml(after) : ''}
      <div class="rahead big${o.won ? ' won' : ''}"><b>${o.won ? w('won', { n: o.lv }) : w('over')}</b>${o.rank ? `<small>${w('rank', { n: o.rank })}</small>` : ''}</div>
      ${got.length ? `<div class="racrates">${got.map((k) => `<span>${crate(k, 'shut')}<small>${box(k)}</small></span>`).join('')}</div>` : ''}
      <button class="primary radoneb">${o.won && o.lv < LEVELS ? w('level', { n: o.lv + 1 }) : w('again')}</button></div>
    <div class="rainfo">${facts(rows)}<div class="rarows"></div></div>`;
}

export function open(host: Host): void {
  // the gear's, the crates' and the knacks' words are other chunks' (src/lab/core/open.ts fetches a page's own)
  void Promise.all([loadWords('gear'), loadWords('box'), loadLate()]).then(() => soon(() => show(host, null)));
}

function show(host: Host, after: After | null): void {
  const save = host.save as Save;
  host.app.querySelector('.rallypage')?.remove();
  const page = openPage(host.app, wordsOf<LobbyKey>('lobby')('rally'), '<div class="rally"></div>');
  page.el.classList.add('rallypage');
  const body = page.el.querySelector<HTMLElement>('.rally');
  if (!body) return;
  const on = <T extends HTMLButtonElement>(sel: string, f: (b: T) => void): void => {
    for (const b of body.querySelectorAll<T>(sel)) tap(b, () => f(b));
  };
  let done = after?.done ?? null;
  let bet = 0;
  let note = '';
  let over: R.Over | null = null;
  let lv = Math.min(LEVELS, rallyOf(save).clear + 1);
  const arm = armer(after !== null);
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
        if (el) body.querySelector('.rarows')?.replaceChildren(el);
        purse(page.el, save); // what the departments paid for the race is in it now
      });
  }

  // the stage was left half way, by the pause menu or with the page
  const { run } = rallyOf(save);
  if (run?.on) {
    note = R.comeBack(save) ? w('leftCost') : w('leftFree');
    host.changed();
  }

  const go = (b: HTMLButtonElement): void => {
    b.disabled = true;
    const off = ride(save, {
      name: () => {
        const r = rallyOf(save).run;
        return r ? w('pill', { n: r.at + 1, m: STAGES, s: r.slips }) : '';
      },
      show: (d, end, home) => show(host, { done: d, end, home }),
      dried: () => show(host, null),
    });
    if (!off) {
      host.changed();
      return draw();
    }
    page.close();
    closeLobby();
  };

  const finish = (): void => {
    over = R.end(save);
    host.changed();
    if (over?.won) cue('coin');
    draw();
  };

  async function saved(): Promise<void> {
    if (await watch(save, 'rally_card', body, () => R.revive(save))) {
      note = w('saved');
      host.changed();
    } else note = coreWord('noAd');
    draw();
  }

  function draw(): void {
    void loadRoads(cellOf(rallyOf(save).run?.lv ?? lv).cls); // the roads of the level's licence (G18a)
    if (!body) return;
    const r = rallyOf(save).run;
    if (r && r.at >= STAGES && !dry(r)) return finish();
    if (r && dry(r) && !(R.canSave(save) && rewardedReady('rally_card'))) return finish();
    const paint = (html: string): void =>
      void patchParts(body, html, { lists: '.rainfo', each: () => wire(r) }).then(() => fill(body, 0));
    if (over) paint(overHtml(over, done));
    else if (r) {
      const dealt = picking(r) && !r.offer.length;
      paint(runHtml(save, r, done, note));
      if (dealt) host.changed(); // what was offered is what will be there after a reload
      if (dry(r)) offer('rally_card');
    } else paint(levelHtml(save, lv, bet));
    purse(page.el, save);
    arm(body.querySelector<HTMLButtonElement>('button.primary'));
  }

  function wire(r: Run | null): void {
    if (rows) body?.querySelector('.rarows')?.replaceChildren(rows);
    on('.ralv', (b) => {
      lv += Number(b.dataset.d);
      bet = 0;
      draw();
    });
    on('.bet', (b) => {
      bet = Number(b.dataset.b);
      draw();
    });
    on('.rago', (b) => {
      if (!r && !R.start(save, lv, bet, gameNow())) return draw();
      go(b);
    });
    on('.ramod', (b) => {
      if (!R.pick(save, Number(b.dataset.mod))) return draw();
      done = null;
      note = '';
      cue('coin');
      host.changed();
      draw();
    });
    on('.raad', () => void saved());
    on('.raend', finish);
    on('.raquit', (b) => {
      if (sure(b, '', undefined, w('sure'))) finish();
    });
    on('.radoneb', () => {
      over = null;
      done = null;
      note = '';
      rows = null;
      lv = Math.min(LEVELS, rallyOf(save).clear + 1);
      draw();
    });
  }

  if (after) draw();
  else soon(draw); // the page itself is one task, and what is on it the next (X06)
  // the newer weapons and the knacks are named and drawn once the rivals' chunk is in
  void loadRivals().then(() => {
    if (body.querySelector('.ramod, .rachip')) draw();
  });
}
