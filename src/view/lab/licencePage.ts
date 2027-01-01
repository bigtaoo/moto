// G10: the licence office's page. Seven plates, D to Legend; under them the one thing that is next: the exam and
// how strong it asks to be, the licence that is passed and waits, with what stays and what comes with it, or
// the single race already asked for. Then the skip: a whole cup in one race. The promotion itself is a ceremony on
// a card of its own, and its button rides on into the new class. The rules are src/lab/licence/rules.ts.

import '../../style.licence.css';
import { SKIP_PAY, rebornPay } from '../../career';
import { gameNow } from '../../clock';
import { reached } from '../../garageRules';
import { getLang, money, num } from '../../i18n';
import { className, coreWord, wordsOf } from '../../i18n/lab';
import type { LicenceKey } from '../../i18n/lab/licence/en.licence';
import type { LobbyKey } from '../../i18n/lab/lobby/en.lobby';
import { type LateKey, tl } from '../../i18n/late';
import { licencePieces } from '../../lab/box/table';
import type { Host } from '../../lab/core/dept';
import { power, recommended } from '../../lab/core/power';
import { classOf } from '../../lab/core/price';
import { lab } from '../../lab/core/run';
import { onward } from '../../onward';
import { ENDLESS } from '../../lab/licence/numbers';
import {
  callOff,
  examPower,
  heldPower,
  officeOf,
  paperOf,
  sit,
  skipDue,
  skipPower,
  takeLicence,
} from '../../lab/licence/rules';
import { LAYER_CLASS } from '../../lab/research/tree';
import type { Save } from '../../meta';
import { tierName } from '../../names';
import { labHook } from '../../raceOpts';
import { type Promoted, promote, rebirthPaint } from '../../rebirth';
import { frameOf } from '../../rebirthGifts';
import { examDue, LAST_CLASS } from '../../rebirthRule';
import { PAINTS } from '../../shop';
import { TIERS } from '../../sim/ladder';
import { sfx } from '../audio';
import { icon } from '../icons';
import { soon } from '../inTurn';
import { keepFocus, patch, taps } from '../patch';
import { openPage } from '../subpage';
import { deptIcon } from './deptIcons';

const w = wordsOf<LicenceKey>('licence');

const LETTERS = ['D', 'C', 'B', 'A', 'S', 'SS'] as const;

/** Pay as a sign says it: `num` would round 1.6 to 2. */
const times = (k: number): string => `×${new Intl.NumberFormat(getLang(), { maximumFractionDigits: 1 }).format(k)}`;
const hex = (c: number): string => `#${c.toString(16).padStart(6, '0')}`;

/** A class's plate: its letter, or a star for the last one. */
const plate = (cls: number): string => `<b class="lcplate c${cls}">${LETTERS[cls] ?? icon('star')}</b>`;

function strip(cls: number): string {
  const cells = Array.from({ length: LAST_CLASS + 1 }, (_, i) => {
    const at = i < cls ? ' class="was"' : i === cls ? ' class="now" aria-current="step"' : '';
    return `<li${at} title="${className(i)}">${plate(i)}<small>${times(rebornPay(i))}</small></li>`;
  });
  return `<ol class="lcstrip">${cells.join('')}</ol>`;
}

const line = (mark: string, text: string, cls = ''): string =>
  `<li${cls ? ` class="${cls}"` : ''}>${mark}<span>${text}</span></li>`;

const swatch = (i: number): string => {
  const p = PAINTS[i];
  return `<i class="lcsw" style="background:linear-gradient(135deg, ${hex(p.body)} 0 55%, ${hex(p.ride)} 55%)"></i>`;
};

const paintLine = (i: number, cls = ''): string =>
  i < 0 ? '' : line(swatch(i), tl('rbPaint', { name: tl(`paint${i}` as LateKey) }), cls);

/** The frame, where class `cls` changes it. */
function frameLine(cls: number, lcls = ''): string {
  const m = frameOf(cls);
  return m ? line(`<i class="lcfr fr-${m}"></i>`, tl('rbFrame', { metal: tl(`rbM_${m}` as LateKey) }), lcls) : '';
}

/** The research layers class `cls` opens, the range kept on one line (U+2060). */
function layersLine(cls: number, lcls = ''): string {
  const n = LAYER_CLASS.flatMap((c, i) => (c === cls ? [i + 1] : []));
  if (!n.length || !lab.shell('research')) return '';
  return line(deptIcon('research'), w('layers', { a: `${n[0]}\u2060`, b: `\u2060${n[n.length - 1]}` }), lcls);
}

const safeLine = (lcls = ''): string => (lab.shell('box') ? line(deptIcon('box'), w('safe'), lcls) : '');
const pieceLine = (cls: number): string => {
  const n = lab.shell('gear') ? licencePieces(cls) : 0;
  return n ? line(deptIcon('gear'), n > 1 ? `${w('piece')} ×${n}` : w('piece')) : '';
};

/** What does not go with a promotion, by number: the player's own money and rides, not a promise. */
const keeps = (save: Save): string =>
  `<ul class="lclist">${line(icon('bag'), `<b>${money(save.cash)}</b>`)}${line(icon('flag'), w('rides', { n: save.garage.owned.length }))}` +
  `${line(deptIcon('research'), w('labKeep'))}${line(icon('user'), w('looks'))}</ul>`;

/** The exam passed: what stays, what comes, and what starts over in one line. */
function ready(save: Save, cls: number): string {
  const to = cls + 1;
  const pay = times(rebornPay(to));
  // what the first division of the new class asks, and what the player will have once the licence is taken: the
  // three upgrade lines go with it
  const after = structuredClone(save);
  promote(after);
  const [need, mine] = [recommended(to, 0), power(lab, after, gameNow())];
  return (
    `<section class="lccard got"><h3>${w('passed', { c: className(to) })}</h3><div class="lctwo">` +
    `<div class="lcget"><h4>${tl('rbGet')}</h4><ul class="lclist">${line(`<b class="lcx">${pay}</b>`, tl('rbPay', { x: pay.slice(1) }))}` +
    `${layersLine(to)}${paintLine(rebirthPaint(to))}${frameLine(to)}${safeLine()}${pieceLine(to)}</ul></div>` +
    `<div><h4>${w('keep')}</h4>${keeps(save)}</div></div>` +
    `<p class="lcsmall">${w('stay')}</p>${asks(w('fair', { n: num(need) }), mine, mine >= need)}` +
    `<div class="lcfoot"><p class="lcsmall">${w('again')}</p><button class="primary lctake">${w('take')}</button></div></section>`
  );
}

/** What a race asks for and what the player has, side by side. */
const asks = (need: string, mine: number, ok: boolean): string =>
  `<p class="lcasks"><span>${need}</span><b class="${ok ? 'ok' : 'low'}">${w('yours', { n: num(mine) })}</b></p>`;

/** The next licence: its exam, or what the exam waits for. */
function exam(save: Save, cls: number, mine: number): string {
  const c = className(cls + 1);
  const need = examPower(save);
  const due = examDue(save);
  return (
    `<section class="lccard"><h3>${w('exam', { c })}</h3><p>${w('examIs')}</p>${asks(w('fair', { n: num(need) }), mine, mine >= need)}` +
    (due
      ? `${save.cup.race ? `<p class="lcsmall">${w('drop')}</p>` : ''}<p class="lcsmall">${w('ifFail')}</p><button class="primary lcsit">${w('sit')} ${icon('play')}</button>`
      : `<p class="lclock">${icon('lock')} <span>${w('when', { tier: tierName(TIERS.length - 1) })}</span></p>`) +
    '</section>'
  );
}

/** The single race that was asked for and not ridden yet. */
const next = (cls: number, isExam: boolean): string =>
  `<section class="lccard got"><h3>${isExam ? w('exam', { c: className(cls + 1) }) : w('skip')}</h3>` +
  `<p>${w(isExam ? 'next' : 'nextSkip')}</p><button class="primary lcride">${tl('rbRide')} ${icon('play')}</button>` +
  `<button class="shift lcoff">${w('off')}</button></section>`;

/** One race for the whole cup. A player strong enough reads why the button is not there: a cup is begun, or this is
 *  a division behind the furthest one. */
function skip(save: Save, mine: number, now: number): string {
  const need = skipPower(save);
  const why = mine < need ? '' : save.cup.race > 0 ? w('skipWhen') : save.div < reached(save) ? w('skipFar') : '';
  return (
    `<section class="lccard"><h3>${w('skip')}</h3><p>${w('skipIs', { n: num(SKIP_PAY * 100) })}</p>` +
    `${asks(w('skipAt', { n: num(need) }), mine, mine >= need)}` +
    `${why ? `<p class="lclock">${icon('lock')} <span>${why}</span></p>` : ''}` +
    `${skipDue(save, now) ? `<button class="shift lcskip">${w('skipGo')}</button>` : ''}</section>`
  );
}

/** The page's body. */
export function bodyHtml(save: Save): string {
  const now = gameNow();
  const cls = classOf(save);
  const mine = power(lab, save, now);
  const paper = paperOf(save);
  const held = heldPower(save);
  const main = officeOf(save).passed
    ? ready(save, cls)
    : paper
      ? next(cls, paper === 'exam')
      : cls < LAST_CLASS
        ? exam(save, cls, mine)
        : `<section class="lccard"><h3>${coreWord('legend')}</h3><p>${w('top', { n: num((ENDLESS - 1) * 100) })}</p></section>`;
  return (
    `<p class="lcwhat">${w('what')}</p>${strip(cls)}` +
    `${held ? `<p class="lcheld">${w('held', { n: num(held) })}</p>` : ''}` +
    `<div class="lccards">${main}${cls > 0 && !paper && !officeOf(save).passed && !save.gate && !save.endless ? skip(save, mine, now) : ''}</div>`
  );
}

export function open(host: Host): void {
  const save = host.save as Save;
  const page = openPage(host.app, wordsOf<LobbyKey>('lobby')('licence'), '');
  page.el.classList.add('licpage');
  const body = page.el.querySelector<HTMLElement>('.pbody');
  if (!body) return;
  const go = (ride: boolean): void => {
    page.close();
    if (labHook.over) onward(labHook.over, ride);
  };
  const draw = (): void => {
    patch(body, bodyHtml(save));
  };
  /** Nothing came of a tap: the page says how things stand now, and the keyboard stays on it. */
  const again = (): void => {
    draw();
    keepFocus(page.el, '.primary', '.back');
  };
  const ask = (paper: 'exam' | 'skip') => (): void => {
    if (!sit(save, paper, gameNow())) return again();
    host.changed();
    go(true);
  };
  taps(body, {
    '.lcsit': ask('exam'),
    '.lcskip': ask('skip'),
    '.lcride': () => go(true),
    '.lcoff': () => {
      callOff(save);
      host.changed();
      go(false); // the world behind the title card was built for the single race
    },
    '.lctake': () => {
      const p = takeLicence(save, gameNow());
      if (!p) return again();
      host.changed();
      page.close();
      ceremony(host.app, save, p);
    },
  });
  soon(draw); // the page itself is one task, and what is on it the next (X06)
}

/** One class up: the new plate stamps down over the old one, then what came with it lands line by line, and what
 *  is still the player's stands under it. No way back from here but on. */
export function ceremony(app: HTMLElement, save: Save, p: Promoted): void {
  const el = document.createElement('div');
  el.className = 'overlay subpage licpage licup';
  const lines = [
    line(`<s>${times(p.was)}</s> <b class="lcx">${times(p.pay)}</b>`, tl('rbPay', { x: times(p.pay).slice(1) })),
    layersLine(p.n),
    paintLine(p.paint),
    frameLine(p.n),
    safeLine(),
    pieceLine(p.n),
  ].filter(Boolean);
  el.innerHTML =
    `<div class="card small"><div class="lcrays"></div><h2 class="win">${w('done')}</h2>` +
    `<div class="lcstamp"><span>${plate(p.n - 1)}</span>${plate(p.n)}</div><p class="lcname">${className(p.n)}</p>` +
    `<div class="lctwo"><ul class="lclist lcnew">${lines.join('')}</ul><div class="lckept"><h4>${w('keep')}</h4>${keeps(save)}</div></div>` +
    `<button class="primary lcgo">${tl('rbRide')} ${icon('play')}</button></div>`;
  app.appendChild(el);
  sfx.fanfare();
  const b = el.querySelector<HTMLButtonElement>('.lcgo');
  if (b)
    b.onclick = () => {
      el.remove();
      if (labHook.over) onward(labHook.over, true);
    };
}
