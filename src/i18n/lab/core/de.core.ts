import type { CoreKey } from './en.core';

export const WORDS: Record<CoreKey, string> = {
  // G01
  cards: 'Karten',
  data: 'Crashdaten',
  gear: 'Ausrüstung',
  power: 'Stärke',
  class: 'Klasse {c}',
  legend: 'Legende',
  // G03
  gapShort: '{n} fehlen',
  gapWays: 'So wirst du am günstigsten stärker:',
  // S217
  sure: 'Sicher? Nochmal tippen',
  full: 'Voll ausgebaut',
  noAd: 'Die Werbung lief nicht bis zum Ende, daher gibt es keine Belohnung.',
  // P12
  most: 'Max. +{n}',
  sureMany: '{n} auf einmal kaufen? Nochmal tippen',
};
