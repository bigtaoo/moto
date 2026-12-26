// P15: "what's new", the page behind the lobby's news door: what each version added (src/view/lab/newsList.ts).
// What is open to the player comes first, with a button that goes there; what is not says what opens it, and has
// no button. Opening the page is reading it: the door's dot is gone from then on (`newsOpened`).

import '../../style.news.css';
import { gameNow } from '../../clock';
import { num } from '../../i18n';
import { className, wordsOf } from '../../i18n/lab';
import type { LobbyKey } from '../../i18n/lab/lobby/en.lobby';
import { tl } from '../../i18n/late';
import type { Gear } from '../../i18n/talk.en';
import { POINTS_FROM } from '../../lab/archive/road';
import type { DeptId } from '../../lab/core/dept';
import { newsOpened, openDept } from '../../lab/core/open';
import { lab } from '../../lab/core/run';
import type { Save } from '../../meta';
import { stageName } from '../../names';
import { DEPT_AT } from '../../opens';
import { deptOn } from '../../remote';
import { rideName } from '../../rideText';
import { WEAPON } from '../../sim/config';
import { VEHICLES } from '../../sim/ladder';
import { CLASS_ROADS } from '../../sim/roads';
import { icon } from '../icons';
import { taps } from '../patch';
import { patchParts } from '../patchParts';
import { scrollHint } from '../scrollHint';
import { openPage } from '../subpage';
import { deptIcon } from './deptIcons';
import { NEWS, type Goods, type News } from './newsList';

const w = wordsOf<LobbyKey>('lobby');

/** What is named one by one, and the licence class each comes with. A weapon whose name did not come is left out. */
export function named(g: Goods, gear: Gear | null): { name: string; cls: number }[] {
  if ('rides' in g)
    return g.rides.map((i) => ({
      name: rideName(i),
      cls: VEHICLES[i].cls ?? 0,
    }));
  if ('roads' in g)
    return g.roads.map((r) => ({
      name: stageName(0, 0, 0, 0, r),
      cls: CLASS_ROADS.findIndex((c) => c.includes(r)),
    }));
  return g.arms.map((k) => ({ name: gear?.weapon[k][0] ?? '', cls: WEAPON[k].cls ?? 0 })).filter((x) => x.name !== '');
}

/** What opens department `id`: so many races, a level of the archive, or the second season. */
export function opensAt(id: DeptId): string {
  const at = DEPT_AT[id];
  if (at !== undefined) return w('nwRace', { n: num(at) });
  return id === 'train' ? w('nwLevel', { n: num(POINTS_FROM) }) : w('nwSeason', { n: num(2) });
}

export interface Row {
  id: string;
  open: boolean;
  html: string;
}

/** The department a piece of news is about, or has its button for. */
const about = (x: News): DeptId | undefined => ('dept' in x ? x.dept : x.go);

const on = (x: News): boolean => {
  const id = about(x);
  return !id || deptOn(id);
};

/** One piece of news as a row: its icon, its name, a line, and a button if there is somewhere to go. */
export function row(x: News, save: Save, gear: Gear | null): Row {
  const now = gameNow();
  const dept = 'dept' in x;
  const goods = !dept && x.goods ? named(x.goods, gear) : [];
  const go = about(x);
  const there = !!go && deptOn(go) && !!lab.shell(go)?.page && lab.open(save, go, now);
  const open = dept ? there : goods.length === 0 || goods.some((g) => g.cls <= save.reborn);
  const art = dept ? deptIcon(x.dept) : icon(x.icon);
  const name = dept ? w(x.dept as LobbyKey) : x.name === 'dareMe' ? tl(x.name) : w(x.name);
  const line = dept ? wordsOf<'what'>(x.dept)('what') : w(x.line);
  const chips = goods.map((g) => `<li>${g.name} <small>${className(g.cls)}</small></li>`).join('');
  return {
    id: x.id,
    open,
    html:
      `<section class="nwrow${open ? '' : ' nwshut'}" data-news="${x.id}">${art}<div><h3>${name}</h3><p>${line}</p>` +
      `${chips ? `<ul>${chips}</ul>` : ''}${dept && !open ? `<p class="nwwhen">${icon('lock')} ${opensAt(x.dept)}</p>` : ''}</div>` +
      `${there ? `<button class="shift" data-go="${go}" aria-label="${w('enter')}: ${name}">${w('enter')}</button>` : ''}</section>`,
  };
}

/** The page's body: each version under its name, what is open to the player before what is still to come. */
export function newsBody(save: Save, gear: Gear | null): string {
  const part = (rows: Row[], head: LobbyKey): string =>
    rows.length ? `<div class="cuphead">${w(head)}</div>${rows.map((r) => r.html).join('')}` : '';
  return NEWS.map((v) => {
    // P13: a department switched off is no news: neither a way in nor a race that opens it, nor what is in it
    const rows = v.news.filter(on).map((x) => row(x, save, gear));
    if (!rows.length) return '';
    return `<p class="nwver">${w(v.name)}</p>${part(
      rows.filter((r) => r.open),
      'nwOpen',
    )}${part(
      rows.filter((r) => !r.open),
      'nwLater',
    )}`;
  }).join('');
}

/** Open it over `app`, with everything it is written with in already (src/view/lab/newsDoor.ts). */
export function openNews(app: HTMLElement, save: Save, gear: Gear | null, redraw: () => void): void {
  const { el } = openPage(app, w('news'), '');
  el.classList.add('newspage');
  const body = el.querySelector('.pbody') as HTMLElement;
  taps(body, { '[data-go]': (b) => void openDept(b.dataset.go as DeptId, save, app, redraw) });
  // X06: some rows to a frame
  void patchParts(body, `<div class="nwlist">${newsBody(save, gear)}</div>`, { lists: '.nwlist', few: 3 });
  scrollHint(el);
  newsOpened(save);
}
