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
  whenPacked: 'Its stars count in races you pack it for.',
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
};

export type ModsKey = keyof typeof WORDS;
