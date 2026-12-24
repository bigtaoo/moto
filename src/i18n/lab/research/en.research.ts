// Research (src/i18n/lab.ts, src/view/lab/researchPage.ts).

export const WORDS = {
  // G07
  what: 'Every fall, knockdown and near miss is crash data. Here it turns into numbers that stay with you.',
  first: 'Crash about, then buy the first level of any line.',
  structure: 'Structure',
  drive: 'Drive',
  strike: 'Strike',
  business: 'Business',
  structureIs: 'Blows do less to you and your teammate',
  driveIs: 'More speed, up to what the class allows',
  strikeIs: 'Harder hits, and a wider bowl when you tumble',
  businessIs: 'More out of every race',
  defence: 'Defence',
  accel: 'Pick-up',
  attack: 'Attack',
  bowl: 'Bowling reach',
  cash: 'Race cash',
  idle: 'Sponsor pay, hours',
  boxCards: 'Extra cards a crate',
  layer: 'Layer {t}',
  step: '{line}, layer {t} ({r}/5)',
  needLevels: 'Layer {t}: {n} more {n|level|levels} in layer {u} first',
  needClass: 'Layer {t} opens at: {c}',
  later: 'Layers {a}–{b} come with the next licences',
  topMax: 'Top speed is at the limit of your class. Pick-up and handling still grow.',
  done: 'All fifteen layers done',
  // G22
  basic: 'Basic research',
  basicAt: 'level {n}',
  basicStep: '{line}: basic research {n}',
};

export type ResearchKey = keyof typeof WORDS;
