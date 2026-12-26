// G16: the training ground's page -- one tree at a time: its twenty nodes in four stages, and under them (beside
// them on a phone on its side) the node looked at: what a level turns the numbers into, and the button that puts
// a point in. The rules are in src/lab/train/.

import '../../style.train.css';
import { gameNow } from '../../clock';
import { money, num, t } from '../../i18n';
import { coreWord, wordsOf } from '../../i18n/lab';
import type { LobbyKey } from '../../i18n/lab/lobby/en.lobby';
import type { TrainKey } from '../../i18n/lab/train/en.train';
import { levelOf } from '../../lab/archive/levels';
import type { Host } from '../../lab/core/dept';
import { classOf, price } from '../../lab/core/price';
import { lab } from '../../lab/core/run';
import { can } from '../../lab/core/wallet';
import { free, learn, trained, wash, washCost } from '../../lab/train/rules';
import {
  canGrow,
  GAIN,
  type GainKey,
  gainOf,
  GATES,
  firstOf,
  isBig,
  type Kind,
  kindOf,
  LEVELS,
  missing,
  NODES,
  SIZE,
  spentAll,
  spentIn,
  type Trained,
  type TreeId,
  TREES,
} from '../../lab/train/tree';
import type { Save } from '../../meta';
import { LAB_TOP } from '../../sim/classes';
import { icon } from '../icons';
import { focusOn, taps } from '../patch';
import { patchParts } from '../patchParts';
import { openPage } from '../subpage';
import { one } from './figures';
import { openShop, shopChip } from './shopChip';
import { short } from './short';
import { sure } from './sure';
import { nodeArt, treeArt } from './trainArt';

const w = wordsOf<TrainKey>('train');
const TREE: Record<TreeId, TrainKey> = { ride: 'tRide', fight: 'tFight', stunt: 'tStunt' };
/** The small nodes that take a sentence; the big ones all have one, `<kind>Is`. */
const TELL: Partial<Record<Kind, TrainKey>> = { bounce: 'bounceIs', stunt: 'stuntsAre' };

/** The class the top speed is held by: D until there is a licence hall (G10). */
const classNow = (save: Save): number => (lab.shell('licence') ? classOf(save) : 0);

/** A node's name: a small one goes by what it trains. */
const nameOf = (k: Kind): string => (k === 'top' ? t('upTop') : k === 'steer' ? t('upSteer') : w(k));
const labelOf = (k: GainKey): string => (k === 'top' ? t('upTop') : k === 'steer' ? t('upSteer') : w(k as TrainKey));

/** One number as the page writes it. */
function say(save: Save, k: GainKey, n: number): string {
  if (k === 'top') return `+${one((n / 1000) * 3.6)}`;
  if (k === 'near' || k === 'ko' || k === 'fall' || k === 'stunt') return `+${money(price(save, n))}`;
  return k === 'crash' ? `+${one(n / 10)}` : `+${one(n / 10)}%`;
}

/** "Attack +3% → +3.5%": all the training there is, and with one level more of this node. */
function gains(save: Save, at: Trained, kind: Kind, full: boolean): string {
  const now = gainOf(at);
  return (Object.entries(GAIN[kind]) as [GainKey, number][])
    .map(([k, more]) => {
      const n = now[k] ?? 0;
      const to = full ? '' : ` → ${say(save, k, n + more)}`;
      return `<li><span>${labelOf(k)}</span> <b>${say(save, k, n)}${to}${k === 'top' ? ` ${t('kmh')}` : ''}</b></li>`;
    })
    .join('');
}

/** What the page is looking at. */
export interface View {
  tree: TreeId;
  node: number;
}

/** The first node of `tree` that takes a point, or its first. */
export const start = (at: Trained, tree: TreeId): number =>
  Math.max(
    0,
    Array.from({ length: SIZE }, (_, i) => i).findIndex((i) => canGrow(at[tree], i)),
  );

function tabs(v: View, at: Trained): string {
  return TREES.map(
    (id) =>
      `<button class="trtab" data-tree="${id}" aria-pressed="${id === v.tree}">${treeArt(id)}` +
      `<span>${w(TREE[id])}</span><small>${spentIn(at[id])}/${SIZE * LEVELS}</small></button>`,
  ).join('');
}

function map(v: View, at: Trained, left: number): string {
  const l = at[v.tree];
  return NODES[v.tree]
    .map((kinds, s) => {
      const shut = missing(l, firstOf(s)) > 0;
      const nodes = kinds.map((k, j) => {
        const i = firstOf(s) + j;
        const n = l[i] ?? 0;
        const cls = [
          'trnode',
          isBig(k) ? 'big' : '',
          shut ? 'off' : n >= LEVELS ? 'full' : n ? 'some' : '',
          !shut && n < LEVELS && left ? 'can' : '',
        ];
        return (
          `<button class="${cls.filter(Boolean).join(' ')}" data-node="${i}" aria-pressed="${i === v.node}" ` +
          `aria-label="${nameOf(k)} ${n}/${LEVELS}">${nodeArt(k)}<i style="--n:${n}"></i></button>`
        );
      });
      const gate = `<em class="${shut ? 'off' : ''}">${shut ? icon('lock') : ''}${GATES[s] || ''}</em>`;
      return `<div class="trstage">${gate}${nodes.join('')}</div>`;
    })
    .join('');
}

/** The buttons of the node looked at, or why there are none. */
function act(save: Save, v: View, at: Trained, left: number): string {
  const n = at[v.tree][v.node] ?? 0;
  const lack = missing(at[v.tree], v.node);
  const no = (s: string, ic = '') => `<div class="trno">${ic}<span>${s}</span></div>`;
  if (n >= LEVELS) return no(coreWord('full'), icon('star'));
  if (lack) return no(w('need', { n: lack }), icon('lock'));
  if (!left) return no(w('next', { n: levelOf(save) + 1 }));
  const more = Math.min(left, LEVELS - n);
  return (
    `<div class="trgo"><button class="primary" data-learn="1">${w('train')}</button>` +
    `${more > 1 ? `<button class="trfill" data-learn="all" aria-label="${w('fill', { n: more })}"><span>${w('fill', { n: more })}</span><b>+${more}</b></button>` : ''}</div>`
  );
}

function see(save: Save, v: View, at: Trained, left: number): string {
  const k = kindOf(v.tree, v.node);
  const n = at[v.tree][v.node] ?? 0;
  const tell = isBig(k) ? (`${k}Is` as TrainKey) : TELL[k];
  const capped = !!GAIN[k].top && lab.sum(save, gameNow()).top >= LAB_TOP[classNow(save)];
  return (
    `<section class="trsee"><div class="tnhead"><h3>${nameOf(k)}</h3><b>${n}/${LEVELS}</b></div>` +
    `${tell ? `<div class="tris">${w(tell)}</div>` : ''}<ul>${gains(save, at, k, n >= LEVELS)}</ul>` +
    `${capped ? `<div class="tris">${w('topMax')}</div>` : ''}${act(save, v, at, left)}</section>`
  );
}

function washing(save: Save, at: Trained): string {
  if (!spentAll(at)) return '';
  const cash = washCost(save, gameNow());
  const off = can(save, { cash }) ? '' : ' disabled';
  return (
    `<div class="trwash"><div class="labpair"><button class="trback"${off}><span>${w('wash')}</span> ` +
    `<b>${money(cash)}</b>${short(save, cash)}</button>${shopChip(save.cash < cash)}</div><small>${w('washIs')}</small></div>`
  );
}

/** The page's body. */
export function bodyHtml(save: Save, v: View): string {
  const at = trained(save);
  const left = free(save);
  return (
    `<div class="tntabs">${tabs(v, at)}</div>` +
    `<div class="tnbar"><b>${w('left', { n: num(left) })}</b><span>${w(`${v.tree}Is`)}</span></div>` +
    `<div class="trmap">${map(v, at, left)}</div>${see(save, v, at, left)}${washing(save, at)}`
  );
}

/** The tree with the most points in it: the one the player is on. */
export const favourite = (at: Trained): TreeId =>
  TREES.reduce((a, id) => (spentIn(at[id]) > spentIn(at[a]) ? id : a), TREES[0]);

export function open(host: Host): void {
  const save = host.save as Save;
  const page = openPage(host.app, wordsOf<LobbyKey>('lobby')('train'), '');
  page.el.classList.add('trainpage');
  const body = page.el.querySelector<HTMLElement>('.pbody');
  if (!body) return;
  const tree = favourite(trained(save));
  const v: View = { tree, node: start(trained(save), tree) };
  /** Draw it again; `focus`: the button to leave a keyboard on, the first of them that is there. */
  const draw = (...focus: string[]): void => {
    void patchParts(body, bodyHtml(save, v), { lists: '.trmap', first: focus[0] });
    focusOn(body, ...focus);
  };
  const tap = (b: HTMLButtonElement): void => {
    const { tree: to, node, learn: how } = b.dataset;
    if (to) {
      v.tree = to as TreeId;
      v.node = start(trained(save), v.tree);
      return draw(`[data-tree="${to}"]`);
    }
    if (node) {
      v.node = Number(node);
      return draw(`[data-node="${node}"]`);
    }
    if (how) {
      if (learn(save, v.tree, v.node, how === 'all')) host.changed();
      return draw(`[data-learn="${how}"]`, '[data-learn]', `[data-node="${v.node}"]`);
    }
    // it costs more each time: asked like all that spends for good (X03)
    if (!sure(b, `<b>${money(washCost(save, gameNow()))}</b>`, undefined, w('sure'))) return;
    if (wash(save, gameNow())) {
      host.changed();
      v.node = start(trained(save), v.tree);
    }
    draw('.trback', `[data-node="${v.node}"]`);
  };
  taps(body, { '.labshop': () => openShop(host, draw), button: tap });
  draw();
}
