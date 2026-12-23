// G01: the departments of the crash lab, in the order everything goes in: a race is settled in it, the
// results card's rows stand in it, the numbers are summed in it. The list is whole from the start, so a card
// that builds a department changes its own shell and never this file. Safe to import from a node script
// (scripts/grow/built.ts): a shell pulls in nothing.

import type { Shell } from './dept';
import { shell as core } from './index';
import { shell as lobby } from '../lobby';
import { shell as archive } from '../archive';
import { shell as box } from '../box';
import { shell as mods } from '../mods';
import { shell as research } from '../research';
import { shell as sponsor } from '../sponsor';
import { shell as licence } from '../licence';
import { shell as gear } from '../gear';
import { shell as rally } from '../rally';
import { shell as crew } from '../crew';
import { shell as trophy } from '../trophy';
import { shell as market } from '../market';
import { shell as train } from '../train';
import { shell as tower } from '../tower';
import { shell as league } from '../league';
import { shell as hunt } from '../hunt';

export const SHELLS: readonly Shell[] = [
  core,
  lobby,
  archive,
  box,
  mods,
  research,
  sponsor,
  licence,
  gear,
  rally,
  crew,
  trophy,
  market,
  train,
  tower,
  league,
  hunt,
];
