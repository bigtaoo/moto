// Opening the garage. Out of garageOpen.ts in X02: it needs the garage, so it comes in the garage's chunk.

import { buyable, gearGap, upLevels } from './garage';
import { stopAt } from './garageOpen';
import type { Garage } from './garageScreen';
import * as funnel from '../funnel';
import { shopActions } from '../shopActions';
import type { Unlocked } from '../rewards';
import type { Save } from '../meta';

/**
 * The garage over the card that asked for it; `back` puts that card up again when it closes (3.3.40).
 * `from` says which way in it was (analytics, 3.3.62); `stop`: it stands before the next race, and `back`
 * starts that race. `screen` is the funnel's screen to go back to, and `got` hears of the achievements a purchase
 * won (owning every ride ..).
 */
export function openGarage(
  g: Garage,
  save: Save,
  got: (won: Unlocked[]) => void,
  licence: () => void,
  back: () => void,
  from: 'results' | 'title' | 'stop',
  screen: string,
): void {
  const t0 = performance.now();
  const cash = save.cash;
  const ups = upLevels(save);
  if (from === 'stop') stopAt(save);
  funnel.event('garage_opened', {
    from,
    cash,
    can_buy: buyable(save),
    ups,
    up_top: save.up.top,
    div: save.div,
    gap: gearGap(save),
    career_race: save.races,
  });
  funnel.setScreen('garage');
  g.show(save, {
    ...shopActions(save, () => g.redraw(), got),
    licence,
    next: from === 'stop',
    close: () => {
      funnel.event('garage_closed', {
        from,
        sec: Math.round((performance.now() - t0) / 1000),
        spent: cash - save.cash,
        ups: upLevels(save) - ups,
        up_top: save.up.top,
        div: save.div,
        cash: save.cash,
      });
      funnel.setScreen(screen);
      g.hide();
      back();
    },
  });
}
