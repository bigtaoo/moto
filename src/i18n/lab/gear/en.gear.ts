// The gear store's words (src/i18n/lab.ts).

export const WORDS = {
  // G11: the sign in front of it (src/view/lab/signPage.ts)
  what: 'Six pieces of gear to wear. Three of a kind always make a better one.',
  first: 'You have three gloves. Merge them.',
  // the six places
  helmet: 'Helmet',
  pads: 'Pads',
  gloves: 'Gloves',
  bumper: 'Bumper',
  motor: 'Motor',
  tyres: 'Tyres',
  // the seven qualities, on a tag of their own beside the place
  q0: 'Common',
  q1: 'Fine',
  q2: 'Rare',
  q3: 'Epic',
  q4: 'Legendary',
  q5: 'Mythic',
  q6: 'Prototype',
  // the five sets
  guard: 'Store Security',
  kitchen: 'Kitchen',
  office: 'Office',
  site: 'Building Site',
  lab: 'Crash Lab',
  // the page
  rule: 'Three alike make one better. Always.',
  mergeAll: 'Merge all',
  mergeThis: 'Merge three',
  wearBest: 'Wear the best',
  wear: 'Wear it',
  worn: 'Worn',
  up: 'Upgrade',
  slotLevel: 'Slot level {n}',
  keeps: 'The level stays when you change gear.',
  classTop: 'Top level for {c}',
  empty: 'Nothing worn here yet.',
  bag: 'Backpack',
  waiting: '{n} waiting for room',
  bagEmpty: 'The backpack is empty.',
  again: 'Reroll',
  charm: 'a charm on your ride',
  // what gear can add
  attack: 'Attack',
  defence: 'Defence',
  both: 'Attack and defence',
  accel: 'Acceleration',
  push: 'Shove distance',
  chain: 'KO chain time',
  bowl: 'Bowling reach',
  wingAttack: 'Teammate attack',
  wingDefence: 'Teammate defence',
  cash: 'Race cash',
  data: 'Crash data',
  idle: 'Sponsor pay, hours',
  // the results card's cheapest ways up
  step: '{name}: slot level {n}',
  // S217
  dearer: 'Each reroll of this piece costs {n}% more than the last.',
};

export type GearKey = keyof typeof WORDS;
