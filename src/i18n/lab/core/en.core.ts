// The crash lab's shared words (src/i18n/lab.ts): the three materials, power and the licence classes.

export const WORDS = {
  // G01
  cards: 'Cards',
  data: 'Crash data',
  gear: 'Gear',
  power: 'Power',
  class: 'Class {c}',
  legend: 'Legend',
  // G03
  gapShort: '{n} short',
  gapWays: 'Cheapest ways up:',
  // S217
  sure: 'Sure? Tap again',
  full: 'Fully upgraded',
  noAd: 'The ad did not play to the end, so there is no reward.',
  // P12
  most: 'Max +{n}',
  sureMany: 'Buy {n} at once? Tap again',
};

export type CoreKey = keyof typeof WORDS;
