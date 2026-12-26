// G07: the research department's page -- four lines on plates of their own: what a line adds by now, its fifteen
// layers as a row of cells, and for every layer that is open what the next level turns the numbers into and what
// it costs. A line ends with the one thing the next layer waits for. The rules are in src/lab/research/.

import '../../style.research.css';
import { money, num, t } from '../../i18n';
import { className, coreWord, wordsOf } from '../../i18n/lab';
import type { LobbyKey } from '../../i18n/lab/lobby/en.lobby';
import type { ResearchKey } from '../../i18n/lab/research/en.research';
import { gameNow } from '../../clock';
import type { Add, Host } from '../../lab/core/dept';
import { power } from '../../lab/core/power';
import { lab } from '../../lab/core/run';
import { coreOf } from '../../lab/core/state';
import { can } from '../../lab/core/wallet';
import { basicsAhead, basicsOf, buy, buyBasic, classNow, levelsAhead, treeOf } from '../../lab/research/rules';
import {
  basicAdd,
  basicCost,
  basicStep,
  costOf,
  finished,
  LAYERS,
  LEVELS,
  levelsIn,
  LINES,
  type Line,
  lineAdd,
  MOST_BASIC,
  nextShut,
  openLayers,
  shut,
  stepAdd,
  type Tree,
} from '../../lab/research/tree';
import type { Save } from '../../meta';
import { LAB_TOP } from '../../sim/classes';
import { deptIcon } from './deptIcons';
import { one } from './figures';
import { icon, type IconName } from '../icons';
import { focusOn, taps } from '../patch';
import { patchParts } from '../patchParts';
import { openPage } from '../subpage';
import { bulkHtml, bulkOf } from './bulk';
import { openShop, shopChip } from './shopChip';

const w = wordsOf<ResearchKey>('research');
const ICON: Record<Line, IconName> = { structure: 'user', drive: 'up', strike: 'burst', business: 'bag' };

const pct = (n: number): string => `+${one(n / 10)}%`;
const kmh = (n: number): string => `+${one((n / 1000) * 3.6)}`;

/** The numbers a line may move: name, how to write one, and its unit. The teammate's defence goes with the
 *  player's and is said in the line's own sentence. */
const SAYS: readonly [Exclude<keyof Add, 'knack' | 'perk2'>, () => string, (n: number) => string, () => string][] = [
  ['defence', () => w('defence'), pct, () => ''],
  ['attack', () => w('attack'), pct, () => ''],
  ['top', () => t('upTop'), kmh, () => ` ${t('kmh')}`],
  ['accel', () => w('accel'), pct, () => ''],
  ['steer', () => t('upSteer'), pct, () => ''],
  ['bowl', () => w('bowl'), pct, () => ''],
  ['cash', () => w('cash'), pct, () => ''],
  ['data', () => coreWord('data'), pct, () => ''],
  ['idle', () => w('idle'), (n) => num(8 + n), () => ''],
  ['boxCards', () => w('boxCards'), (n) => `+${num(n)}`, () => ''],
];

/** "Defence +1% → +1.5%", one line a number: what the line adds by now, and with `more`. `capped`: top speed has
 *  no more to give in this class. */
function gains(now: Add, more: Add, capped: boolean): string {
  return SAYS.filter(([k]) => more[k] && !(capped && k === 'top'))
    .map(([k, name, say, unit]) => {
      const n = now[k] ?? 0;
      return `<span>${name()} <b>${say(n)} → ${say(n + (more[k] ?? 0))}</b>${unit()}</span>`;
    })
    .join('');
}

/** What the player is short of, in words; empty when the level can be bought. */
function short(save: Save, cost: { cash: number; data: number }): string {
  const data = cost.data - coreOf(save).data;
  const cash = cost.cash - save.cash;
  return [
    data > 0 ? `${coreWord('data')}: ${coreWord('gapShort', { n: num(data) })}` : '',
    cash > 0 ? coreWord('gapShort', { n: money(cash) }) : '',
  ]
    .filter(Boolean)
    .map((s) => `<span>${s}</span>`)
    .join('');
}

/** One thing to buy: its name, how far it is, what the next level does, and its price on the button. */
function buyRow(
  save: Save,
  line: Line,
  layer: number,
  name: string,
  at: string,
  fx: string,
  cost: { cash: number; data: number },
): string {
  const ok = can(save, cost);
  const more = bulkHtml((n) => (layer > LAYERS ? basicsAhead(save, line, n) : levelsAhead(save, line, layer, n)));
  return (
    `<div class="rsrow${ok ? ' can' : ''}" data-line="${line}" data-layer="${layer}"><div class="rswhat"><b>${name} <small>${at}</small></b>` +
    `<div class="rsfx">${fx}</div>${ok ? '' : `<div class="rsshort">${short(save, cost)}</div>`}</div>` +
    // not where data is wanting too: cash alone would not buy it
    shopChip(save.cash < cost.cash && can(save, { data: cost.data })) +
    `<button class="rsbuy" data-line="${line}" data-layer="${layer}"${ok ? '' : ' disabled'}>` +
    `<span>${money(cost.cash)}</span><span>${deptIcon('research')} ${num(cost.data)}</span></button>${more}</div>`
  );
}

function layerRow(save: Save, line: Line, tree: Tree, layer: number, capped: boolean): string {
  const r = levelsIn(tree[line], layer);
  const fx = gains(lineAdd(line, tree[line]), stepAdd(line, tree[line], layer), capped);
  return buyRow(save, line, layer, w('layer', { t: layer }), `${r}/${LEVELS}`, fx, costOf(layer, r + 1));
}

/** The line's last node (G22), once its fifteen layers are done: the same row, and it never fills up. */
function basicRow(save: Save, line: Line, tree: Tree): string {
  const n = basicsOf(save)[line];
  const at = w('basicAt', { n: num(n) });
  if (n >= MOST_BASIC) return `<p class="rslock">${w('basic')}: ${at}</p>`;
  const now: Add = { ...lineAdd(line, tree[line]) };
  for (const [k] of SAYS) now[k] = (now[k] ?? 0) + (basicAdd(line, n)[k] ?? 0);
  return buyRow(save, line, LAYERS + 1, w('basic'), at, gains(now, basicStep(line, n + 1), false), basicCost(n + 1));
}

/** What the next locked layer waits for: levels in the one under it, or a class. */
function lockLine(line: Line, tree: Tree, cls: number): string {
  const at = nextShut(tree[line], cls);
  if (at === null) return openLayers(tree[line], cls).length ? '' : `<p class="rslock">${coreWord('full')}</p>`;
  const why = shut(tree[line], at, cls);
  if (!why) return '';
  const say =
    'need' in why
      ? w('needLevels', { t: at, n: why.need, u: at - 1 })
      : w('needClass', { t: at, c: className(why.cls) });
  return `<p class="rslock">${icon('lock')} <span>${say}</span></p>`;
}

function lineCard(save: Save, line: Line, tree: Tree, cls: number, capped: boolean): string {
  const cells = Array.from({ length: LAYERS }, (_, i) => {
    const n = levelsIn(tree[line], i + 1);
    const off = shut(tree[line], i + 1, cls) ? ' class="off"' : '';
    return `<i${off}><u style="height:${(100 * n) / LEVELS}%"></u></i>`;
  }).join('');
  const rows = openLayers(tree[line], cls)
    .map((n) => layerRow(save, line, tree, n, capped))
    .join('');
  return (
    `<section class="rsline" data-line="${line}" tabindex="-1"><h3>${icon(ICON[line])} ${w(line)}</h3>` +
    `<p class="rsis">${w(`${line}Is`)}</p><div class="rscells" aria-hidden="true">${cells}</div>` +
    `${line === 'drive' && capped ? `<p class="rsis">${w('topMax')}</p>` : ''}${rows}${lockLine(line, tree, cls)}${finished(tree[line]) ? basicRow(save, line, tree) : ''}</section>`
  );
}

/** The page's body. */
export function bodyHtml(save: Save): string {
  const now = gameNow();
  const tree = treeOf(save);
  const cls = classNow(save);
  const capped = lab.sum(save, now).top >= LAB_TOP[cls];
  const have = [
    [coreWord('data'), num(coreOf(save).data)],
    [coreWord('power'), num(power(lab, save, now))],
  ];
  return (
    `<div class="rshave">${have.map(([k, v]) => `<span>${k} <b>${v}</b></span>`).join('')}</div>` +
    `<div class="rslines">${LINES.map((line) => lineCard(save, line, tree, cls, capped)).join('')}</div>`
  );
}

export function open(host: Host): void {
  const save = host.save as Save;
  const page = openPage(host.app, wordsOf<LobbyKey>('lobby')('research'), '');
  page.el.classList.add('respage');
  const body = page.el.querySelector<HTMLElement>('.pbody');
  if (!body) return;
  const draw = (first = ''): void => {
    void patchParts(body, bodyHtml(save), { lists: '.rslines', first });
  };
  /** Buy the next `n` levels of what `d` names. */
  const did = ({ line, layer }: DOMStringMap, n: number): boolean => {
    const at = line as Line;
    if (!(Number(layer) > LAYERS ? buyBasic(save, at, n) : buy(save, at, Number(layer), n))) return false;
    host.changed();
    draw(`[data-line="${line}"]`);
    return true;
  };
  taps(body, {
    '.labbulk button': (b) => {
      const { line, layer } = (b.closest('.rsrow') as HTMLElement).dataset;
      const n = bulkOf(b);
      // never on the price of one more, which would buy at a press, nor on Back: on the line it was for
      if (n && did({ line, layer }, n))
        focusOn(
          body,
          `.rsrow[data-line="${line}"][data-layer="${layer}"] .labbulk button`,
          `.rsline[data-line="${line}"]`,
        );
    },
    '.labshop': () => openShop(host, draw),
    '.rsbuy': (b) => {
      const { line, layer } = b.dataset;
      if (!did(b.dataset, 1)) return;
      // the same button again, for a keyboard; the layer may have been finished with this level
      focusOn(page.el, `.rsbuy[data-line="${line}"][data-layer="${layer}"]`, '.back');
    },
  });
  draw();
}
