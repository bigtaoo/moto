// What the results screen's buttons spend cash on (upgrades, rides, paint, a weapon for the next race) and the
// achievements paid out: each purchase pays, saves, is counted and redraws the screen.

import { buyUpgrade, chooseRide, type UpKey } from './garageRules';
import { choosePaint, chooseHat, wear, buyCarry } from './shop';
import { buyTune, repair } from './tune';
import { storeSave, type Save } from './meta';
import { unlock, type Unlocked } from './rewards';
import type { WeaponKind } from './sim/config';
import * as funnel from './funnel';
import * as platform from './platform';
import * as tele from './telemetry';
import { cue } from './cues';

type Fields = Record<string, string | number | boolean>;

/** Count achievements just won (the caller shows them). */
export function counted(save: Save, got: Unlocked[]): Unlocked[] {
  for (const a of got) funnel.event('achievement', { id: a.id, n: save.ach.length, cash: a.pay });
  if (got.length) cue('coin');
  return got;
}

/** The title card's "watch an ad, double today's streak pay" button. */
export function streakDouble(save: Save, btn: HTMLButtonElement, redraw: () => void): void {
  btn.onclick = () => {
    btn.disabled = true;
    void platform.showRewarded('streak_double').then((ok) => {
      if (ok && !save.streak.doubled) {
        save.cash += save.streak.pay;
        save.streak.doubled = true;
        storeSave(save);
        cue('coin');
      }
      redraw();
    });
  };
}

/** The results screen's shop buttons; `got` hears of achievements a purchase won (owning every ride ..). */
export function shopActions(save: Save, redraw: () => void, gotAch: (u: Unlocked[]) => void) {
  // 3.3.79: paints and hats come out of the show purse, so what a purchase cost is the drop across both
  // purses -- measuring `cash` alone would have priced every paint at $0 and gone through without a coin
  // sound or a `bought` of its own.
  const spend = (event: string, act: () => boolean, fields: (price: number) => Fields) => {
    const had = save.cash + save.show;
    if (!act()) return;
    const price = had - save.cash - save.show;
    funnel.event(event, { ...fields(price), price, cash: save.cash, show: save.show });
    if (price > 0) {
      tele.bought();
      cue('coin');
    }
    gotAch(counted(save, unlock(save)));
    storeSave(save);
    redraw();
  };
  return {
    spend,
    buy: (k: UpKey) =>
      spend(
        'upgrade_purchased',
        () => buyUpgrade(save, k),
        () => ({ upgrade_id: k, level: save.up[k] }),
      ),
    // 3.3.83: the division stop fits a whole stack of top speed on one tap. Each level is its own
    // `upgrade_purchased` -- that is how the next read tells speed from toughness -- but the coin, the
    // save and the redraw happen once: five `buy` calls in a row played five copies of one sample on the
    // same millisecond, which is not five coins, it is one coin five times as loud.
    buyLevels: (k: UpKey, n: number) => {
      let got = 0;
      for (let i = 0; i < n; i++) {
        const had = save.cash;
        if (!buyUpgrade(save, k)) break;
        got++;
        funnel.event('upgrade_purchased', {
          upgrade_id: k,
          level: save.up[k],
          price: had - save.cash,
          cash: save.cash,
          show: save.show,
        });
        tele.bought();
      }
      if (!got) return;
      cue('coin');
      gotAch(counted(save, unlock(save)));
      storeSave(save);
      redraw();
    },
    ride: (v: number) =>
      spend(
        'ride_chosen',
        () => chooseRide(save, v),
        (p) => ({ ride: v, bought: p > 0 }),
      ),
    paint: (i: number) =>
      spend(
        'paint_chosen',
        () => choosePaint(save, i),
        (p) => ({ paint: i, bought: p > 0 }),
      ),
    hat: (i: number) =>
      spend(
        'hat_chosen',
        () => chooseHat(save, i),
        (p) => ({ hat: i, bought: p > 0 }),
      ),
    // S14: the third kind of look
    back: (i: number) =>
      spend(
        'back_chosen',
        () => wear(save, 'back', i),
        (p) => ({ back: i, bought: p > 0 }),
      ),
    carry: (k: WeaponKind) =>
      spend(
        'weapon_bought',
        () => buyCarry(save, k),
        () => ({ weapon: k }),
      ),
    tune: (k: UpKey) =>
      spend(
        'tune_bought',
        () => buyTune(save, k),
        () => ({ upgrade_id: k, level: save.up[k] }),
      ),
    repair: () =>
      spend(
        'repair_bought',
        () => repair(save),
        () => ({ wear: 0 }),
      ),
  };
}
