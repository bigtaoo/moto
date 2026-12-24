// The licence class as the garage writes it: "Class C", and the last one by its own name.

import { tl } from '../i18n/late';
import { tierName } from '../names';
import { TIERS } from '../sim/ladder';

const LETTERS = ['D', 'C', 'B', 'A', 'S', 'SS'] as const;

export const classLetter = (n: number): string =>
  LETTERS[n] ? tl('rbBadge', { n: LETTERS[n] }) : tierName(TIERS.length - 1);
