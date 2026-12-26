// G19: the crash tower's page. On the one side a floor: what it takes, what its three stars are, the power it asks for
// and the green button; on the other ten of the tower's windows. The same page stands over the results when a floor is
// over. The rules are src/lab/tower/rules.ts, the way into the race and back src/lab/tower/flow.ts.

import '../../style.box.css';
import '../../style.gear.css';
import '../../style.tower.css';
import { gameNow } from '../../clock';
import { cue } from '../../cues';
import { money, num, ord, t } from '../../i18n';
import { className, coreWord, loadWords, wordsOf } from '../../i18n/lab';
import type { LobbyKey } from '../../i18n/lab/lobby/en.lobby';
import type { TowerKey } from '../../i18n/lab/tower/en.tower';
import { loadLate } from '../../i18n/late';
import { purse } from '../../lab/core/around';
import type { Host } from '../../lab/core/dept';
import { power } from '../../lab/core/power';
import { lab, type LabEnd } from '../../lab/core/run';
import { floorOf } from '../../lab/tower/floors';
import { sofar, under } from '../../lab/tower/judge';
import * as R from '../../lab/tower/rules';
import { bits, cleared, starsOf, towerOf } from '../../lab/tower/run';
import { askedFor, BOSS_EVERY, FLOORS, STAR_STEP, WEEKLY } from '../../lab/tower/table';
import { load } from '../../lazy';
import type { Save } from '../../meta';
import { weekOf } from '../../weekly';
import { icon } from '../icons';
import { loadRoads } from '../sceneryLoad';
import { armer } from '../arm';
import { after as soon } from '../inTurn';
import { tap } from '../patch';
import { patchParts } from '../patchParts';
import { openPage } from '../subpage';
import { crate } from './boxArt';
import { pieceTile } from './gearArt';
import { makeRows } from './rows';
import { floorName, kindPic, placeOnly, ruleOf, starRules, twist, windowsHtml } from './towerArt';
import { weekEnds } from './weekEnds';

const w = wordsOf<TowerKey>('tower');

/** A floor that is just over, and the way home from it. */
interface After {
  done: R.Done;
  end: Promise<LabEnd | null>;
  home: () => void;
}

const head = (no: number, week: number): string => {
  const f = floorOf(no, week);
  const small = [className(f.cls), twist(f)].filter(Boolean).join(' · ');
  return `<div class="tohead">${kindPic(f.kind)}<span><b>${floorName(no)}</b><small>${small}</small></span></div>`;
};

/** The three stars: which of them are had, and in a result (`now`) how it went. */
const starsHtml = (rules: string[], had: number, now?: { bits: number; how: string[] }): string =>
  `<ul class="tostars">${rules
    .map((r, k) => {
      const on = (had | (now?.bits ?? 0)) & (1 << k);
      return `<li class="${on ? 'on' : ''}">${icon('star')}<span>${r}</span>${now ? `<b class="${now.bits & (1 << k) ? 'ok' : ''}">${now.how[k]}</b>` : ''}</li>`;
    })
    .join('')}</ul>`;

const chip = (text: string): string => `<span class="tochip">${text}</span>`;

/** What a first clear of floor `no` gives. */
function prizeHtml(no: number): string {
  const p = R.prizeOf(no);
  return `<div class="toprize"><b>${w('prize')}</b>${chip(`+${num(p.data)} ${coreWord('data')}`)}${
    p.cards ? chip(`+${num(p.cards)} ${coreWord('cards')}`) : ''
  }${p.gear ? chip(`+${num(p.gear)} ${coreWord('gear')}`) : ''}${p.boxes.iron ? crate('iron', 'shut') : ''}</div>`;
}

/** Floor `no`, to be ridden or only looked at. */
export function floorHtml(save: Save, no: number, week: number): string {
  const tw = towerOf(save);
  const next = R.nextFloor(tw, week);
  if (no > FLOORS && next === null) return `<div class="tolead"><div class="toover">${w('tenDone')}</div></div>`;
  const f = floorOf(no, week);
  const mine = power(lab, save, gameNow());
  const asks = askedFor(no);
  const can = R.canRide(tw, no, week);
  const had = no > FLOORS ? 0 : bits(tw, no);
  const rules = no > FLOORS ? [ruleOf(f)] : starRules(f);
  return `<div class="tolead">${head(no, week)}${starsHtml(rules, had)}
      <div class="topower ${mine >= asks ? 'ok' : 'short'}"><span>${w('asks')} <b>${num(asks)}</b></span><span>${w('yours')} <b>${num(mine)}</b></span></div>
      ${can ? `<button class="primary togo">${w(had ? 'again' : 'go')}</button>` : `<div class="toshut">${icon('lock')}<span>${no > FLOORS && no < (next ?? 0) ? w('ok') : w('shut', { n: num(no > FLOORS ? no - FLOORS - 1 : no - 1) })}</span></div>`}
      ${had || !(can || no > cleared(tw)) ? '' : prizeHtml(no)}</div>`;
}

/** The ten windows and the way up and down, the stars and the crate they lead to. */
export function towerHtml(save: Save, block: number, at: number, week: number): string {
  const tw = towerOf(save);
  const top = cleared(tw) >= FLOORS ? FLOORS / BOSS_EVERY : FLOORS / BOSS_EVERY - 1;
  const from = block * BOSS_EVERY + 1;
  const ten = from > FLOORS;
  const c = R.nextCrate(tw);
  const have = starsOf(tw);
  const arrow = (d: number): string => {
    const to = block + d;
    const name = floorName(Math.max(1, to * BOSS_EVERY + 1));
    return `<button class="tolift${d < 0 ? ' dn' : ''}" data-d="${d}" aria-label="${name}"${to < 0 || to > top ? ' disabled' : ''}>${icon('up')}</button>`;
  };
  const now = gameNow();
  // with the clock held no time is said: the ten floors' own name stands there
  const sign = ten
    ? weekEnds(week, now) || w('week', { n: `<span>1–${num(BOSS_EVERY)}</span>` })
    : `${num(from)}–${num(from + BOSS_EVERY - 1)}`;
  return `<div class="tobuild"><div class="tosign">${arrow(-1)}<b>${sign}</b>${arrow(1)}</div>${windowsHtml(tw, block, at, R.nextFloor(tw, week), week)}</div>
    <div class="tototal"><b>${icon('star')} ${num(have)} / ${num(FLOORS * 3)}</b>${
      c
        ? `<span class="tobar"><i style="width:${Math.round(((have - c.at + STAR_STEP) / STAR_STEP) * 100)}%"></i></span><small>${w('crate', { n: num(c.at) })}</small>${crate(c.kind, 'shut')}`
        : ''
    }</div>
    <div class="tonote">${ten ? w('tenWhat') : cleared(tw) ? w('leave') : `${w('what')} ${w('leave')}`}</div>`;
}

/** A floor that is over. */
export function overHtml(d: R.Done, next: number | null): string {
  const { f, v } = d;
  const n = sofar(f, d.tally, d.place);
  const place = t('place', { o: ord(d.place) });
  const count = under(f) ? num(n) : `${num(Math.min(n, f.want))} / ${num(f.want)}`;
  const how = [
    placeOnly(f) ? place : `${count} · ${place}`,
    num(v.falls),
    `${num(Math.min(v.downs, f.downs))} / ${num(f.downs)}`,
  ];
  const rules = f.no > FLOORS ? [ruleOf(f)] : starRules(f);
  const got = [
    d.cash ? chip(`+${money(d.cash)}`) : '',
    d.data ? chip(`+${num(d.data)} ${coreWord('data')}`) : '',
    d.cards ? chip(`+${num(d.cards.n)} ${coreWord('cards')}`) : '',
    ...d.gear.map((p) => pieceTile(p.slot, p)),
    ...[...(d.boxes.iron ? (['iron'] as const) : []), ...d.crates].map((k) => crate(k, 'shut')),
  ].join('');
  // cleared: on to the next floor's page, or back to the tower from its top; not cleared: the same floor at once
  const go = v.stars
    ? `<button class="primary toon">${next === null ? w('ok') : floorName(next)}</button>`
    : `<button class="primary togo">${w('again')}</button>`;
  return `<div class="tolead"><div class="tohead ${v.stars ? 'won' : 'lost'}">${kindPic(f.kind)}<span><b>${v.stars ? w('ok') : w('no')}</b><small>${floorName(f.no)}</small></span></div>
      ${starsHtml(rules, d.was, { bits: v.stars, how })}<div class="toprize">${got}</div>${go}</div>`;
}

/** The way into the race brings the race's end and the lobby along, so it is fetched next to the page. */
const wayIn = (loud: boolean) =>
  load('lab.tower.flow', () => Promise.all([import('../../lab/tower/flow'), import('./lobbyPage')]), { loud });

export function open(host: Host): void {
  void wayIn(false); // there by the time the button is tapped
  // the gear's words are another chunk's (src/lab/core/open.ts fetches a page's own)
  void Promise.all([loadWords('gear'), loadLate()]).then(() => soon(() => show(host, null)));
}

function show(host: Host, after: After | null): void {
  const save = host.save as Save;
  host.app.querySelector('.towerpage')?.remove();
  const page = openPage(host.app, wordsOf<LobbyKey>('lobby')('tower'), '<div class="tower"></div>');
  page.el.classList.add('towerpage');
  const body = page.el.querySelector<HTMLElement>('.tower');
  if (!body) return;
  const on = <T extends HTMLButtonElement>(sel: string, f: (b: T) => void): void => {
    for (const b of body.querySelectorAll<T>(sel)) tap(b, () => f(b));
  };
  const week = (): number => weekOf(gameNow());
  const upNext = (): number => R.nextFloor(towerOf(save), week()) ?? FLOORS + WEEKLY;
  const blockOf = (no: number): number => Math.floor((no - 1) / BOSS_EVERY);
  let done = after?.done ?? null;
  let no = done?.f.no ?? upNext();
  let block = blockOf(no);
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
        if (el) body.querySelector('.torows')?.replaceChildren(el);
        purse(page.el, save); // what the departments paid for the race is in it now
      });
  }

  const go = async (b: HTMLButtonElement): Promise<void> => {
    b.disabled = true;
    const on = no;
    const m = await wayIn(true);
    if (page.el.isConnected === false) return; // left while it came
    if (!m) return look(no); // it did not come, and the note says so
    const off = m[0].ride(save, on, {
      name: (f, n) =>
        placeOnly(f) ? floorName(f.no) : `${floorName(f.no)} · ${under(f) ? n : Math.min(n, f.want)}/${f.want}`,
      rule: ruleOf,
      show: (d, end, home) => show(host, { done: d, end, home }),
    });
    if (!off) return look(upNext()); // the week turned over on the open page
    page.close();
    m[1].closeLobby();
  };

  /** Look at floor `n`, and at the ten it is one of. */
  function look(n: number): void {
    no = n;
    block = blockOf(n);
    done = null;
    draw();
  }

  function draw(first = ''): void {
    if (!body) return;
    void loadRoads(floorOf(no, week()).cls); // the roads of the floor's licence (G18a)
    const lead = done ? overHtml(done, R.nextFloor(towerOf(save), week())) : floorHtml(save, no, week());
    const info = `<div class="toinfo"><div class="torows"></div>${towerHtml(save, block, no, week())}</div>`;
    void patchParts(body, lead + info, { lists: '.toinfo', first, each: wire });
    purse(page.el, save);
    arm(body.querySelector<HTMLButtonElement>('button.primary'));
  }

  function wire(): void {
    if (!body) return;
    if (rows && done) body.querySelector('.torows')?.replaceChildren(rows);
    on('.towin', (b) => look(Number(b.dataset.no)));
    on('.tolift', (b) => {
      block += Number(b.dataset.d);
      draw('.tolift');
    });
    on('.togo', (b) => void go(b));
    on('.toon', () => look(upNext()));
  }

  if (after) draw();
  else soon(draw); // the page itself is one task, and what is on it the next (X06)
  if (done?.v.stars) cue('coin');
}
