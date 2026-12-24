// The mod bay's words (src/i18n/lab.ts).

export const WORDS = {
  // G06: the sign in front of it (src/view/lab/signPage.ts)
  what: 'Cards and cash become stars. Each star makes a ride or a weapon better for good.',
  first: 'Pick one with enough cards and give it its second star.',
  // the page
  weapons: 'Weapons',
  attack: 'Attack',
  defence: 'Defence',
  accel: 'Acceleration',
  whenRidden: 'Its stars count when you ride it.',
  whenPacked: "Its stars count whenever it's in your hand.",
  topFull: '{c}: top speed limit reached',
  raise: 'Fit star {n}',
  lack: '{n} more {n|card|cards}',
  noCash: 'Not enough cash',
  garageFirst: 'Buy it in the garage first',
  full: 'All six stars fitted',
  // the third star, by the ride's knack; its name stands in front
  more_magnet: 'Reach for pick-ups +{n}%.',
  more_two: 'You start with a spare frying pan.',
  more_swivel: 'Swing reach +{n}%.',
  more_grip: 'Handling +{n}%.',
  more_rocket: 'Haymakers wind up another {n}% faster.',
  more_heavy: 'Shove +{n}%.',
  // the results card's cheapest ways up
  step: '{name}: star {n}',
  packedOne: 'Packed weapon',
  // G17
  more_mow: 'Tails lose speed {n}% faster.',
  more_bags: 'You carry one more suitcase.',
  more_drip: 'Hit points come back {n}% faster.',
  more_bumper: 'Flings riders {n}% harder.',
  more_bounce: 'Pumps up {n}% faster.',
  more_launch: 'The catapult pulls {n}% harder.',
  classFirst: 'Unlocks: {c}',
  fx_reach: 'Reaches {n} m further.',
  fx_push: 'Shoves {n}% harder.',
  fx_cd: 'Ready again {n}% sooner.',
  fx_stun: 'Riders reel {n} s longer.',
  fx_slow: 'Takes another {n}% off their speed.',
  fx_blind: 'Blinds them for {n} s.',
  fx_steal: 'Chance to disarm +{n}%.',
  fx_sweep: 'Hits a second rider too.',
  fx_uses: 'Uses +{n}.',
  fx_last: 'The last hit does {n} extra damage.',
  fx_range: 'Flies {n} m further.',
  fx_big: 'The patch is {n}% wider.',
  fx_keep: 'Nothing knocks it out of your hand.',
  does_plunger: 'Sticks to a rider and pulls them in.',
  does_baguette: 'Hits very hard, then snaps after a few.',
  does_hammer: 'Barely hurts, but sends riders flying.',
  does_mop: 'Long reach, and it leaves a wet patch.',
  does_sign: 'Slow and heavy. Hits two riders at once.',
  // G22
  plate: 'Add plate {n}',
  plates: 'Plating {n}',
  plateIs: 'Past six stars it takes plates: +{n}% each, and there is no last one.',
  plateStep: '{name}: plate {n}',
};

export type ModsKey = keyof typeof WORDS;
