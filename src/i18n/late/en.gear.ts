// The rides and the weapons of the licence classes (G17), part of the late words: each language's `xx.looks.ts`
// takes its own of these in, so they come in the same chunk (src/view/rideText.ts reads them).

export const NEW_GEAR_EN = {
  // G17
  // the rides the licence classes open (src/sim/rides.ts)
  ride6: 'Lawn Mower',
  ride7: 'Luggage Trolley',
  ride8: 'Hospital Bed',
  ride9: 'Bumper Car',
  ride10: 'Inflatable Duck',
  ride11: 'Test Sled',
  blurb6: 'Four speeds, no blade guard.',
  blurb7: 'Borrowed from the airport. Forever.',
  blurb8: 'Visiting hours are over.',
  blurb9: 'Still has a coin in it.',
  blurb10: 'Do not use near cacti.',
  blurb11: 'Built for one wall. Yours to steer.',
  // their knacks: the name, and what it does
  kn_mow: 'Side chute',
  kn_mow_is: 'Whoever tails you closely eats grass and loses speed.',
  kn_bags: 'Spare suitcases',
  kn_bags_is: 'Three hits land on a suitcase instead. It drops and trips the next rider.',
  kn_drip: 'Drip stand',
  kn_drip_is: 'Gets a hit point back every few seconds of riding.',
  kn_bumper: 'Rubber ring',
  kn_bumper_is: 'Riders who touch your side are flung away.',
  kn_bounce: 'Full of air',
  kn_bounce_is: 'Runs into a car and bounces over it, then pumps up again.',
  kn_launch: 'Catapult',
  kn_launch_is: 'Back up to speed in no time after a fall.',
  // what opens them, after "Unlocks:" (rideAt, unlocks)
  rideCls: 'class {c}',
  // the class past SS: the licence's own word for it (lab/core `legend`), which the garage cannot wait for
  rideTop: 'Legend',
  // a rival fell over a suitcase the player dropped
  intoBag: 'TRIPPED ON YOUR LUGGAGE! +${n}',
};

export type NewGearTable = Record<keyof typeof NEW_GEAR_EN, string>;
