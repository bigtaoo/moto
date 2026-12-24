// §3.3.206: which card ids there are. The ledger, the test bay and the flea market each had a rule of their own,
// and the market's knew no number past nine: a stall with `w10` on it was drawn again at every reading.
import { WEAPON } from '../../sim/config';
import { VEHICLES } from '../../sim/ladder';
import { CREW } from '../crew/table';
import type { CardId } from './state';

/** How many there are of what a card can be for. */
const OF: Record<string, number> = { r: VEHICLES.length, w: Object.keys(WEAPON).length, m: CREW.length };

/** Whether `v` names a ride, a weapon or a mate there is. */
export const isCard = (v: unknown): v is CardId =>
  typeof v === 'string' && /^[rwm](0|[1-9]\d?)$/.test(v) && Number(v.slice(1)) < OF[v[0]];
