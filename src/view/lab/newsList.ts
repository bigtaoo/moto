// P15: what each version added, newest first: the data of the "what's new" page (src/view/lab/newsPage.ts). It ships
// with the game; nothing is fetched. A new version is one more block at the top with the next number, its words
// at the end of src/i18n/lab/lobby/, and `NEWS_N` (src/lab/core/doors.ts) up by one.
//
// A department needs its id and no words: its name and the sentence on its sign are there in every language.

import type { LobbyKey } from '../../i18n/lab/lobby/en.lobby';
import type { DeptId } from '../../lab/core/dept';
import type { NewArm } from '../../sim/arms';
import type { IconName } from '../icons';

/** Things of a kind that come with the licence classes, named as the rest of the game names them. */
export type Goods = { rides: readonly number[] } | { arms: readonly NewArm[] } | { roads: readonly number[] };

export interface DeptNews {
  id: string;
  dept: DeptId;
}
export interface OtherNews {
  id: string;
  icon: IconName;
  /** Its name; `dare` is a late word (the button it is about). */
  name: LobbyKey | 'dareMe';
  line: LobbyKey;
  goods?: Goods;
  /** The department to go to, for one that has a place there. */
  go?: DeptId;
}
export type News = DeptNews | OtherNews;

export interface Version {
  n: number;
  name: LobbyKey;
  news: readonly News[];
}

const depts = (...ids: DeptId[]): DeptNews[] => ids.map((dept) => ({ id: dept, dept }));

export const NEWS: readonly Version[] = [
  {
    // everything after r65 (§3.3.176-250). The ride above class SS is left for the player to find, and the store's
    // new doors and packs are not news: only some platforms sell anything, and the page is not there to sell
    n: 1,
    name: 'nwLab',
    news: [
      ...depts('archive', 'box', 'mods', 'research', 'sponsor', 'crew', 'trophy', 'market', 'gear', 'rally'),
      ...depts('tower', 'league', 'hunt', 'licence', 'train'),
      {
        id: 'paints',
        icon: 'star',
        name: 'nwPaints',
        line: 'nwPaintsIs',
        go: 'archive',
      },
      { id: 'dare', icon: 'user', name: 'dareMe', line: 'nwDareIs' },
      {
        id: 'rides',
        icon: 'flame',
        name: 'nwRides',
        line: 'nwRidesIs',
        goods: { rides: [6, 7, 8, 9, 10] },
      },
      {
        id: 'arms',
        icon: 'burst',
        name: 'nwArms',
        line: 'nwArmsIs',
        goods: { arms: ['plunger', 'baguette', 'hammer', 'mop', 'sign'] },
      },
      {
        id: 'roads',
        icon: 'flag',
        name: 'nwRoads',
        line: 'nwRoadsIs',
        goods: { roads: [5, 6, 7, 8, 9] },
      },
      // P15b: what the cards after §3.3.229 brought: P05, P12 (three) and P10 with P11
      { id: 'back', icon: 'star', name: 'nwBack', line: 'nwBackIs' },
      { id: 'odds', icon: 'target', name: 'nwOdds', line: 'nwOddsIs', go: 'box' },
      { id: 'power', icon: 'burst', name: 'nwPow', line: 'nwPowIs' },
      { id: 'many', icon: 'wrench', name: 'nwMany', line: 'nwManyIs' },
      { id: 'data', icon: 'user', name: 'nwData', line: 'nwDataIs' },
    ],
  },
];
